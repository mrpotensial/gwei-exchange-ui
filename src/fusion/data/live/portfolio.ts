/**
 * Live portfolio adapter, the read methods. Contract: ../contracts/portfolio.ts.
 * The write method (`planWithdraw`) lives in ./portfolio.writes.ts and is spread in at the end.
 *
 * Balances: `GET /api/balances?address=&network=monad-mainnet|monad-testnet`, repaired here because the route has known defects
 * (design-v2/build/ctx/ENDPOINTS-EXISTING.md 2.7, APP-MAP-06-08 F2 and F3):
 *   - USD is 0 for everything but a few stablecoins: it called `/api/tokens/prices`, which does not exist upstream.
 *     The api agent repaired the route: each row now has `priceUsd` (backend market list, native MON from WMON, bad stablecoin
 *     rows dropped to `null`) and this adapter uses it. A route without that field is priced here from `GET /api/tokens/market`
 *     with the same rules. A price that cannot be trusted is dropped, never replaced with a guess.
 *   - `formatted` has 6 decimals and `Number(raw)` loses precision. This adapter uses the raw string with bigint math.
 *   - The list holds up to 100 tokens, most of them zero and some duplicates. Rows with no balance are dropped, except MON.
 *   - The 6 faucet test tokens are not in the route. They are added from `FAUCET_TOKENS` with a chain read, flagged `isTest`, with no
 *     price and no share of the net worth.
 *   - The native balance is read again over `/api/rpc`, so a silent zero from the route does not show.
 * A failed RPC read answers 502 from the route (never 0), so the hook shows its error state. A token whose own call failed is
 * missing from `balances` (see `failedTokens`): its row is unknown, not zero.
 * Testnet tokens have no value: on Testnet every row has `usd: null` and the total is `null`. The market prices are mainnet prices.
 *
 * "In orders": the route knows nothing about limit orders. `inOrders` is "0" here. The hook `usePortfolioBalances` merges
 * `limit.getReserved` in when the limit service is on.
 *
 * Net worth history, order history and fills have no backend yet. Each returns `[]` until the endpoint exists. The call sits behind a
 * flag at the top of this file, so wiring it later is one line plus the agreed response shape.
 */
import { erc20Abi, formatEther, parseEther, type ContractFunctionParameters } from "viem"
import { z } from "zod"

import { ESSENTIAL_TOKENS } from "@/config/tokens"

import { FAUCET_TOKENS, MON_FEE_RESERVE, NATIVE_ADDRESS, NETWORK_KEY, WMON_ADDRESSES } from "../../lib/constants"
import {
  balanceListSchema,
  fillRowSchema,
  historyPointSchema,
  netWorthSchema,
  orderHistoryRowSchema,
  transferRowSchema,
  withdrawQuoteSchema,
  type AdapterContext,
  type BalanceList,
  type BalanceRow,
  type FillRow,
  type HistoryPoint,
  type NetWorth,
  type OrderHistoryRow,
  type PortfolioService,
  type TransferRow,
  type WithdrawQuote,
} from "../contracts"
import { floorDec, numToDec, percentOf, sumDec, trimDec, unitsToDec, usdOf } from "../decimal-math"
import { ServiceError, isAddress, isServiceError, parseResponse, type Address, type HistoryRange, type Network } from "../types"
import { readBalance, transferRequest } from "../chain/erc20"
import { estimateTxFee } from "../chain/gas"
import { isNativeAddress, readTokenMeta } from "../chain/tokens"
import { takeBalancesChanged } from "../../state/plans"
import { httpError, httpGet } from "./_http"
import { createPortfolioWrites } from "./portfolio.writes"

/** Flip to `true` when the backend routes exist and answer the shapes described in the contract. Until then each call returns `[]`. */
const HISTORY_ENDPOINT_READY = false
const ORDERS_ENDPOINT_READY = false
/** `GET /api/portfolio/{address}/transfers` does not exist yet (see `listTransfers` in the contract). */
const TRANSFERS_ENDPOINT_READY = false

// ---------------------------------------------------------------------------------------------------------------
// Route schemas
// ---------------------------------------------------------------------------------------------------------------
const balancesRouteSchema = z.object({
  address: z.string(),
  balances: z.array(
    z.object({
      tokenAddress: z.string(),
      symbol: z.string(),
      name: z.string(),
      decimals: z.number().int(),
      /** The raw balance as an integer string. */
      balance: z.string().regex(/^\d+$/, "Expected an integer string"),
      usdValue: z.number().optional(),
      /** USD price of one token. `null` when the route has no truthful price. Absent on a route that is not repaired yet. */
      priceUsd: z.number().nullable().optional(),
      isNative: z.boolean().optional(),
    }),
  ),
})

/** `GET /api/tokens/market`: only the fields used for pricing. */
const marketRouteSchema = z.object({
  data: z.object({
    tokens: z.array(
      z.object({
        address: z.string(),
        symbol: z.string().optional(),
        logo: z.string().nullish(),
        type: z.string().nullish(),
        price: z.union([z.string(), z.number()]).nullish(),
      }),
    ),
  }),
})

/** Planned: `GET /api/portfolio/{address}/history?range=` answers `{ success: true, data: [{ t: seconds, usd: string }] }`. */
const historyBodySchema = z.object({ data: z.array(z.object({ t: z.number(), usd: z.string() })) })
/** Planned: `GET /api/orders/{address}/history` and `/fills` answer `{ success: true, data: [...] }` with the contract row shapes. */
const orderRowsBodySchema = z.object({ data: z.array(orderHistoryRowSchema) })
const fillRowsBodySchema = z.object({ data: z.array(fillRowSchema) })
/** Planned: `GET /api/portfolio/{address}/transfers` answers `{ success: true, data: TransferRow[] }`. */
const transferRowsBodySchema = z.object({ data: z.array(transferRowSchema) })

// ---------------------------------------------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------------------------------------------
interface PriceEntry {
  price: string
  logo: string | null
}

const PRICE_PAGE = "/api/tokens/market?limit=100&offset=0"
const PRICE_SHARE_MS = 10_000
/** A stablecoin outside this band is a broken price (AUSD shows 32.43). Drop it. */
const STABLE_BAND = { min: 0.5, max: 1.5 }
const MAX_PRICE = 1e9

function saneNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) && n > 0 && n < MAX_PRICE ? n : null
}

/** Address (lower case) to price and logo. Empty when the market list is down: rows then have no USD value. */
async function fetchPrices(): Promise<Map<string, PriceEntry>> {
  const out = new Map<string, PriceEntry>()
  try {
    const res = await httpGet(PRICE_PAGE)
    if (!res.ok) return out
    const parsed = marketRouteSchema.safeParse(res.body)
    if (!parsed.success) return out
    for (const t of parsed.data.data.tokens) {
      const n = saneNumber(t.price)
      if (n === null) continue
      if (t.type === "stablecoin" && (n < STABLE_BAND.min || n > STABLE_BAND.max)) continue
      out.set(t.address.toLowerCase(), { price: trimDec(String(t.price)), logo: t.logo ?? null })
    }
  } catch {
    return out
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Logos and test tokens
// ---------------------------------------------------------------------------------------------------------------
/** The market list gives USDC the Monad diamond as its logo. The config logos are right for the tokens it knows. */
function configLogos(network: Network): Map<string, string> {
  const out = new Map<string, string>()
  const list = ESSENTIAL_TOKENS[NETWORK_KEY[network]] ?? {}
  for (const t of Object.values(list)) if (t.logoUrl) out.set(t.address.toLowerCase(), t.logoUrl)
  return out
}

type McResult = { status: "success"; result: unknown } | { status: "failure"; error: Error }

async function readTestTokens(ctx: AdapterContext, address: Address): Promise<BalanceRow[]> {
  try {
    const results = (await ctx.rpcFor("mainnet").multicall({
      contracts: FAUCET_TOKENS.map((t): ContractFunctionParameters => ({ address: t.address, abi: erc20Abi, functionName: "balanceOf", args: [address] })),
      allowFailure: true,
    })) as McResult[]
    const rows: BalanceRow[] = []
    FAUCET_TOKENS.forEach((t, i) => {
      const r = results[i]
      if (!r || r.status !== "success" || typeof r.result !== "bigint" || r.result <= BigInt(0)) return
      const amount = unitsToDec(r.result, t.decimals)
      rows.push({
        token: { address: t.address, symbol: t.symbol, name: t.name, decimals: t.decimals, logoUrl: t.logoUrl, isNative: false, isTest: true, badge: null },
        balance: amount,
        available: amount,
        inOrders: "0",
        price: null,
        usd: null,
        percent: null,
      })
    })
    return rows
  } catch {
    // The test tokens are an extra. A failed read leaves them out; it never fails the balances.
    return []
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------------------------------------------
function failure(source: string, error: unknown): ServiceError {
  if (isServiceError(error)) return error
  const message = error instanceof Error ? error.message : String(error)
  return new ServiceError("unavailable", `${source} failed: ${message}`, { cause: error })
}

/** The most MON that a wallet can send when the fee is not known: the balance minus the fee reserve, rounded down to 4 decimals. */
function maxWithReserve(balance: bigint): string {
  const reserve = parseEther(MON_FEE_RESERVE)
  return balance > reserve ? floorDec(formatEther(balance - reserve), 4) : "0"
}

export function createLivePortfolioService(ctx: AdapterContext): PortfolioService {
  let priceShare: { at: number; promise: Promise<Map<string, PriceEntry>> } | null = null
  function prices(): Promise<Map<string, PriceEntry>> {
    const now = Date.now()
    if (priceShare && now - priceShare.at < PRICE_SHARE_MS) return priceShare.promise
    const promise = fetchPrices()
    priceShare = { at: now, promise }
    return promise
  }

  async function getBalances(address: Address): Promise<BalanceList> {
    if (!isAddress(address)) throw new ServiceError("unauthenticated", "Log in to see your balances.")
    const network = ctx.getNetwork()
    const priced = network === "mainnet"
    const rpc = ctx.rpcFor(network)

    const [route, nativeBalance, testRows] = await Promise.all([
      // `fresh=1` skips the route's 10 s cache. Only the refetch that follows a confirmed plan sends it: that read must see the
      // new balances. Polls and mounts use the cache.
      httpGet(`/api/balances?address=${address}&network=${NETWORK_KEY[network]}${takeBalancesChanged() ? "&fresh=1" : ""}`),
      rpc.getBalance({ address }).catch(() => null),
      network === "mainnet" ? readTestTokens(ctx, address) : Promise.resolve<BalanceRow[]>([]),
    ])
    if (!route.ok) throw httpError("GET /api/balances", route)
    const body = parseResponse(balancesRouteSchema, route.body, "GET /api/balances")

    // A repaired route prices every row itself (`priceUsd`: the backend market list, native MON from WMON, bad stablecoin rows dropped).
    // An older route has no such field: then this adapter prices the rows from the market list.
    const routePriced = body.balances.some((b) => b.priceUsd !== undefined)
    const market = priced && !routePriced ? await prices() : new Map<string, PriceEntry>()

    const logos = configLogos(network)
    const wmon = WMON_ADDRESSES[NETWORK_KEY[network]]
    const monPrice = priced && !routePriced && wmon ? (market.get(wmon.toLowerCase())?.price ?? null) : null

    interface Draft {
      row: BalanceRow
      usd: string | null
    }
    const seen = new Set<string>()
    const drafts: Draft[] = []
    let sawNative = false

    for (const item of body.balances) {
      if (!isAddress(item.tokenAddress)) continue
      const key = item.tokenAddress.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      if (item.decimals < 0 || item.decimals > 36) continue
      const isNative = item.isNative === true || key === NATIVE_ADDRESS
      let raw = BigInt(item.balance)
      if (isNative) {
        sawNative = true
        // A silent zero from the route is worse than a second read. The chain read wins when it worked.
        if (nativeBalance !== null) raw = nativeBalance
      }
      if (raw === BigInt(0) && !isNative) continue

      let price: string | null = null
      if (priced && routePriced) {
        const p = item.priceUsd
        price = typeof p === "number" && Number.isFinite(p) && p > 0 && p < MAX_PRICE ? numToDec(p) : null
      } else if (priced) {
        if (isNative) price = monPrice
        else {
          price = market.get(key)?.price ?? null
          // The route still prices a few stablecoins. Keep that number when the market list has none.
          if (price === null && item.usdValue && item.usdValue > 0 && raw > BigInt(0)) {
            const units = Number(unitsToDec(raw, item.decimals))
            if (units > 0) price = trimDec((item.usdValue / units).toFixed(8))
          }
        }
      }
      const amount = unitsToDec(raw, item.decimals)
      const usd = price === null ? null : usdOf(raw, item.decimals, price)
      drafts.push({
        usd,
        row: {
          token: {
            address: item.tokenAddress,
            symbol: item.symbol,
            name: item.name,
            decimals: item.decimals,
            logoUrl: logos.get(key) ?? market.get(key)?.logo ?? null,
            isNative,
            isTest: false,
            badge: null,
          },
          balance: amount,
          available: amount,
          inOrders: "0",
          price,
          usd,
          percent: null,
        },
      })
    }

    // The route did not list MON (it should always). Add it from the chain read, so a funded wallet never shows empty.
    if (!sawNative && nativeBalance !== null) {
      const amount = unitsToDec(nativeBalance, 18)
      const nativeRowPrice = priced && routePriced ? (body.balances.find((b) => b.isNative)?.priceUsd ?? null) : monPrice
      const nativePrice = nativeRowPrice === null || nativeRowPrice === undefined ? null : typeof nativeRowPrice === "number" ? numToDec(nativeRowPrice) : nativeRowPrice
      const usd = nativePrice === null ? null : usdOf(nativeBalance, 18, nativePrice)
      drafts.unshift({
        usd,
        row: {
          token: { address: NATIVE_ADDRESS, symbol: "MON", name: "Monad", logoUrl: logos.get(NATIVE_ADDRESS) ?? null, decimals: 18, isNative: true, isTest: false, badge: null },
          balance: amount,
          available: amount,
          inOrders: "0",
          price: nativePrice,
          usd,
          percent: null,
        },
      })
    }
    if (drafts.length === 0 && testRows.length === 0) throw new ServiceError("unavailable", "GET /api/balances returned no rows.", { retryable: true })

    const known = drafts.map((d) => d.usd).filter((u): u is string => u !== null)
    const totalUsd = known.length > 0 ? sumDec(known) : null
    const rows: BalanceRow[] = drafts.map(({ row, usd }) => ({ ...row, percent: usd !== null && totalUsd !== null ? percentOf(usd, totalUsd) : null }))
    rows.push(...testRows)

    return parseResponse(balanceListSchema, { address, rows, totalUsd, updatedAt: Date.now() }, "portfolio.getBalances")
  }

  async function getNetWorth(address: Address): Promise<NetWorth> {
    const list = await getBalances(address)
    return parseResponse(netWorthSchema, { usd: list.totalUsd, updatedAt: list.updatedAt }, "portfolio.getNetWorth")
  }

  async function getNetWorthHistory(address: Address, range: HistoryRange): Promise<HistoryPoint[]> {
    if (!HISTORY_ENDPOINT_READY) return []
    const res = await httpGet(`/api/portfolio/${address}/history?range=${range}`)
    if (res.status === 404) return []
    if (!res.ok) throw httpError("GET /api/portfolio/{address}/history", res)
    const body = parseResponse(historyBodySchema, res.body, "GET /api/portfolio/{address}/history")
    return body.data
      .map((p) => parseResponse(historyPointSchema, { time: p.t * 1000, usd: p.usd }, "portfolio.getNetWorthHistory"))
      .sort((a, b) => a.time - b.time)
  }

  async function listOrderHistory(address: Address, opts?: { offset?: number; limit?: number }): Promise<OrderHistoryRow[]> {
    if (!ORDERS_ENDPOINT_READY) return []
    const res = await httpGet(`/api/orders/${address}/history?offset=${opts?.offset ?? 0}&limit=${opts?.limit ?? 50}`)
    if (res.status === 404) return []
    if (!res.ok) throw httpError("GET /api/orders/{address}/history", res)
    return parseResponse(orderRowsBodySchema, res.body, "GET /api/orders/{address}/history").data
  }

  async function listFills(address: Address, opts?: { offset?: number; limit?: number }): Promise<FillRow[]> {
    if (!ORDERS_ENDPOINT_READY) return []
    const res = await httpGet(`/api/orders/${address}/fills?offset=${opts?.offset ?? 0}&limit=${opts?.limit ?? 50}`)
    if (res.status === 404) return []
    if (!res.ok) throw httpError("GET /api/orders/{address}/fills", res)
    return parseResponse(fillRowsBodySchema, res.body, "GET /api/orders/{address}/fills").data
  }

  async function listTransfers(address: Address, opts?: { offset?: number; limit?: number }): Promise<TransferRow[]> {
    if (!TRANSFERS_ENDPOINT_READY) return []
    const res = await httpGet(`/api/portfolio/${address}/transfers?offset=${opts?.offset ?? 0}&limit=${opts?.limit ?? 50}`)
    if (res.status === 404) return []
    if (!res.ok) throw httpError("GET /api/portfolio/{address}/transfers", res)
    return parseResponse(transferRowsBodySchema, res.body, "GET /api/portfolio/{address}/transfers").data
  }

  /** An ERC-20 withdrawal: `max` is the whole token balance and the fee (in MON) comes from a `transfer` estimate. */
  async function getTokenWithdrawQuote(to: Address, token: Address, from: Address): Promise<WithdrawQuote> {
    const network = ctx.getNetwork()
    try {
      const [meta, balance] = await Promise.all([readTokenMeta(ctx, network, token), readBalance(ctx, network, token, from)])
      const probe = transferRequest(token, to, balance > BigInt(0) ? balance : BigInt(1))
      const estimate = await estimateTxFee(ctx, { from, to: probe.to, data: probe.data, value: probe.value }, network)
      return parseResponse(
        withdrawQuoteSchema,
        { fee: estimate === null ? null : { amount: estimate.fee, symbol: "MON", usd: null }, max: unitsToDec(balance, meta.decimals) },
        "portfolio.getWithdrawQuote",
      )
    } catch (error) {
      throw failure("portfolio.getWithdrawQuote", error)
    }
  }

  async function getWithdrawQuote(params: { to: Address; amount?: string; token?: Address }): Promise<WithdrawQuote> {
    if (!isAddress(params.to)) throw new ServiceError("invalid_input", "Addresses start with 0x and have 40 more characters.")
    const from = ctx.getActiveAddress()
    if (!from) throw new ServiceError("unauthenticated", "Log in to withdraw.")
    if (params.token && isAddress(params.token) && !isNativeAddress(params.token)) return getTokenWithdrawQuote(params.to, params.token, from)
    const rpc = ctx.rpc

    let balance: bigint
    try {
      balance = await rpc.getBalance({ address: from })
    } catch (error) {
      throw failure("portfolio.getWithdrawQuote", error)
    }

    // Gas limit times the max fee per gas. Monad charges the limit, so this is the real cost, not an upper guess.
    let fee: bigint | null = null
    const tryPrepare = async (value: bigint) => {
      const prepared = await rpc.prepareTransactionRequest({ account: from, to: params.to, value, parameters: ["fees", "gas"] } as never)
      const p = prepared as { gas?: bigint; maxFeePerGas?: bigint; gasPrice?: bigint }
      const perGas = p.maxFeePerGas ?? p.gasPrice
      if (p.gas === undefined || perGas === undefined) throw new Error("no fee in the prepared request")
      return p.gas * perGas
    }
    let wanted = BigInt(0)
    try {
      wanted = params.amount && Number(params.amount) > 0 ? parseEther(floorDec(params.amount, 18)) : BigInt(0)
    } catch {
      wanted = BigInt(0)
    }
    try {
      // An amount above the balance fails the estimate. A plain transfer costs the same either way, so retry with zero.
      fee = await tryPrepare(wanted > balance ? BigInt(0) : wanted).catch(() => tryPrepare(BigInt(0)))
    } catch {
      fee = null
    }

    const max = fee === null ? maxWithReserve(balance) : balance > fee ? floorDec(formatEther(balance - fee), 4) : "0"
    return parseResponse(
      withdrawQuoteSchema,
      { fee: fee === null ? null : { amount: formatEther(fee), symbol: "MON", usd: null }, max },
      "portfolio.getWithdrawQuote",
    )
  }

  const reads: Omit<PortfolioService, keyof ReturnType<typeof createPortfolioWrites>> = {
    getBalances: (address) => getBalances(address).catch((e: unknown) => Promise.reject(failure("portfolio.getBalances", e))),
    getNetWorth: (address) => getNetWorth(address).catch((e: unknown) => Promise.reject(failure("portfolio.getNetWorth", e))),
    getNetWorthHistory: (address, range) => getNetWorthHistory(address, range).catch((e: unknown) => Promise.reject(failure("portfolio.getNetWorthHistory", e))),
    listOrderHistory: (address, opts) => listOrderHistory(address, opts).catch((e: unknown) => Promise.reject(failure("portfolio.listOrderHistory", e))),
    listFills: (address, opts) => listFills(address, opts).catch((e: unknown) => Promise.reject(failure("portfolio.listFills", e))),
    listTransfers: (address, opts) => listTransfers(address, opts).catch((e: unknown) => Promise.reject(failure("portfolio.listTransfers", e))),
    getWithdrawQuote,
  }

  return { ...reads, ...createPortfolioWrites(ctx) }
}
