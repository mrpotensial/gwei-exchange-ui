/**
 * Shared domain types for the Fusion data layer.
 *
 * Rules:
 * - Amounts and prices are decimal strings (`Decimal`). Use `bigint` only at the chain edge, inside adapters.
 * - A value the source cannot give is `null`. Live adapters never invent data.
 * - Timestamps are milliseconds since the epoch, except `Candle.time` (seconds, as TradingView expects).
 * - Percentages are plain numbers: `-11.68` means minus 11.68 percent. Basis points have the suffix `Bps`.
 */
import { z } from "zod"

// ---------------------------------------------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------------------------------------------
export type Address = `0x${string}`
export type Hex = `0x${string}`
/** 143 is Monad Mainnet. 10143 is Monad Testnet. */
export type ChainId = 143 | 10143
export type Network = "mainnet" | "testnet"
/** A decimal string such as "1234.5678". No exponent, no thousands separator. */
export type Decimal = string
export type Unsubscribe = () => void

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/
const HEX_RE = /^0x[a-fA-F0-9]*$/
const DECIMAL_RE = /^-?\d+(\.\d+)?$/

export const addressSchema = z.string().regex(ADDRESS_RE, "Expected a 0x address").transform((v) => v as Address)
export const hexSchema = z.string().regex(HEX_RE, "Expected 0x hex").transform((v) => v as Hex)
export const decimalSchema = z.string().regex(DECIMAL_RE, "Expected a decimal string")
export const chainIdSchema = z.union([z.literal(143), z.literal(10143)])
export const networkSchema = z.enum(["mainnet", "testnet"])

export function isAddress(value: unknown): value is Address {
  return typeof value === "string" && ADDRESS_RE.test(value)
}

export function sameAddress(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase()
}

// ---------------------------------------------------------------------------------------------------------------
// Tokens and pairs
// ---------------------------------------------------------------------------------------------------------------
/** "verified" is a Gwei reviewed token. "known" is on a token list. "unknown" is neither. No source exists yet (owner question 3). */
export const tokenBadgeSchema = z.enum(["verified", "known", "unknown"])
export type TokenBadge = z.infer<typeof tokenBadgeSchema>

export const tokenSchema = z.object({
  address: addressSchema,
  symbol: z.string(),
  name: z.string(),
  decimals: z.number().int().min(0).max(36),
  /** Absolute URL or a path under `/tokens/`. `null` shows the monogram circle. */
  logoUrl: z.string().nullable(),
  /** True for native MON (the zero address). */
  isNative: z.boolean().default(false),
  /** True for the test tokens (tWMON2, tUSDC2, tUSDT, tDAI, tWBTC, tWETH). They have no value. */
  isTest: z.boolean().default(false),
  badge: tokenBadgeSchema.nullable().default(null),
})
export type Token = z.infer<typeof tokenSchema>

/** Identifies a trading pair. `base` is the token the user buys on Buy. `pairAddress` is optional and can be resolved. */
export const pairRefSchema = z.object({
  base: addressSchema,
  quote: addressSchema,
  pairAddress: addressSchema.nullish(),
})
export type PairRef = z.infer<typeof pairRefSchema>

export const pairSchema = z.object({
  base: tokenSchema,
  quote: tokenSchema,
  pairAddress: addressSchema.nullable(),
  /** "WMON / USDC" */
  symbol: z.string(),
  /** The DEX that holds the pair, for example "Uniswap-V3". */
  dex: z.string().nullable(),
})
export type Pair = z.infer<typeof pairSchema>

/** TradingView resolutions. "D" is one day, "W" is one week. The UI shows "1D" and "1W". */
export const resolutionSchema = z.enum(["1", "5", "15", "60", "240", "D", "W"])
export type Resolution = z.infer<typeof resolutionSchema>

/** Chart series use numbers, not decimal strings: TradingView takes numbers. `time` is in seconds. */
export const candleSchema = z.object({
  time: z.number().int(),
  open: z.number(),
  high: z.number(),
  low: z.number(),
  close: z.number(),
  volume: z.number(),
})
export type Candle = z.infer<typeof candleSchema>

/** An amount with its symbol and an optional USD value. */
export const moneySchema = z.object({
  amount: decimalSchema,
  symbol: z.string(),
  usd: decimalSchema.nullable().default(null),
})
export type Money = z.infer<typeof moneySchema>

export type Side = "buy" | "sell"
export const sideSchema = z.enum(["buy", "sell"])

export type HistoryRange = "1d" | "1w" | "all"
export const historyRangeSchema = z.enum(["1d", "1w", "all"])

// ---------------------------------------------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------------------------------------------
export interface Paged<T> {
  items: T[]
  /** Total rows at the source for this query. `null` when the source does not say. */
  total: number | null
  offset: number
  limit: number
  hasMore: boolean
  /** When the source data was fetched (ms). `null` for data without a time. */
  updatedAt: number | null
}

export function pagedSchema<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    items: z.array(item),
    total: z.number().int().nonnegative().nullable(),
    offset: z.number().int().nonnegative(),
    limit: z.number().int().nonnegative(),
    hasMore: z.boolean(),
    updatedAt: z.number().nullable(),
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------------------------
/**
 * Error codes. Each contract lists the codes that its methods can throw.
 * The UI maps a code to copy. It never shows `message` to the user unless the board says so.
 */
export type ServiceErrorCode =
  // generic
  | "unknown"
  | "unavailable" // the source is down or returns nothing usable
  | "not_implemented" // the adapter is a stub
  | "disabled" // the service mode is "off"
  | "not_found"
  | "invalid_input"
  | "parse" // a live response failed its zod schema
  | "network" // no connection
  | "timeout"
  | "rate_limited"
  | "unauthenticated" // no session
  | "unsupported_network" // the feature does not work on this network
  // transactions
  | "no_route" // no liquidity for the pair
  | "price_impact" // above the user's max
  | "insufficient_balance"
  | "insufficient_gas" // no MON for the network fee
  | "user_rejected" // the user cancelled the passkey prompt
  | "reverted" // the transaction reverted on chain
  | "still_confirming" // no receipt after the hard timeout
  // lend
  | "lend_blocked" // a Gwei product block, for example supply a token you borrow
  | "health_factor" // the action would drop the health factor below 1.00
  // wallet and account
  | "name_invalid" // wallet name: 1 to 24 characters
  | "name_taken" // wallet name: not unique
  | "invalid_code" // email code: wrong
  | "expired_code" // email code: expired
  | "popup_blocked"
  | "popup_closed"
  | "passkey_cancelled"
  | "passkey_unsupported"
  | "already_linked"
  | "last_method" // the last sign-in method cannot go
  | "last_passkey"
  | "invalid_secret" // import: bad seed phrase or key
  | "offline"
  | "setup_failed" // sign-up setup failed
  // limit and alerts
  | "limit_unavailable"
  | "below_min_size"
  | "above_max_size"
  | "alert_wrong_side"
  | "alert_limit" // 20 alerts

const RETRYABLE_CODES: ReadonlySet<ServiceErrorCode> = new Set<ServiceErrorCode>([
  "unavailable",
  "network",
  "timeout",
  "rate_limited",
  "offline",
  "still_confirming",
  "setup_failed",
])

export interface ServiceErrorOptions {
  retryable?: boolean
  cause?: unknown
  /** Extra data for the UI, for example `{ feeSpent: "0.0021" }` or `{ min: "1.5" }`. */
  detail?: Record<string, unknown>
}

export class ServiceError extends Error {
  readonly code: ServiceErrorCode
  readonly retryable: boolean
  readonly detail: Record<string, unknown>
  readonly isServiceError = true as const

  constructor(code: ServiceErrorCode, message?: string, options: ServiceErrorOptions = {}) {
    super(message ?? code, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = "ServiceError"
    this.code = code
    this.retryable = options.retryable ?? RETRYABLE_CODES.has(code)
    this.detail = options.detail ?? {}
  }
}

export function isServiceError(value: unknown): value is ServiceError {
  return value instanceof ServiceError || (typeof value === "object" && value !== null && (value as { isServiceError?: unknown }).isServiceError === true)
}

/** Wrap anything into a `ServiceError`. A `ServiceError` passes through unchanged. */
export function toServiceError(value: unknown, fallback: ServiceErrorCode = "unknown"): ServiceError {
  if (isServiceError(value)) return value as ServiceError
  if (value instanceof DOMException && value.name === "AbortError") return new ServiceError("timeout", "Request aborted", { cause: value, retryable: true })
  const message = value instanceof Error ? value.message : typeof value === "string" ? value : "Unknown error"
  return new ServiceError(fallback, message, { cause: value })
}

/** The plain shape of an error inside serialisable state (a step, an outcome, a query result). */
export interface ServiceErrorInfo {
  code: ServiceErrorCode
  message: string
  retryable: boolean
  detail?: Record<string, unknown>
}

export function toErrorInfo(error: unknown): ServiceErrorInfo {
  const e = toServiceError(error)
  return { code: e.code, message: e.message, retryable: e.retryable, detail: Object.keys(e.detail).length ? e.detail : undefined }
}

/**
 * Parse a live response with its zod schema. A mismatch throws `ServiceError("parse")`, so a backend change
 * fails loudly in one place. `source` names the route or call, for example "GET /api/lending".
 */
export function parseResponse<S extends z.ZodTypeAny>(schema: S, data: unknown, source: string): z.output<S> {
  const result = schema.safeParse(data)
  if (result.success) return result.data
  const first = result.error.issues[0]
  const where = first ? `${first.path.join(".") || "(root)"}: ${first.message}` : "invalid"
  throw new ServiceError("parse", `${source} returned an unexpected shape. ${where}`, { retryable: false, cause: result.error })
}

// ---------------------------------------------------------------------------------------------------------------
// Mode and scenario names
// ---------------------------------------------------------------------------------------------------------------
export const SERVICE_NAMES = [
  "market",
  "book",
  "swap",
  "limit",
  "lend",
  "portfolio",
  "wallet",
  "auth",
  "passkey",
  "watchlist",
  "alerts",
  "faucet",
  "settings",
  "system",
] as const
export type ServiceName = (typeof SERVICE_NAMES)[number]
export type ServiceMode = "live" | "mock" | "off"
