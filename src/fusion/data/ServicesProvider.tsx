"use client"

/**
 * `ServicesProvider`: builds every service once (live or mock per the registry) and provides them through context.
 *
 *   <ServicesProvider>{children}</ServicesProvider>     mount once, inside the Turnkey and Query providers
 *   useServices()          all services
 *   useService("market")   one service. Hooks in `data/hooks/` use it. UI does not.
 *   useIdentity()          who is logged in (status, active address, account key)
 *   useActiveAddress(), useAccountKey(), useIsLoggedIn(), useNetwork(), useAdapterContext()
 *
 * Needs: `QueryClientProvider` (`src/providers/query-provider.tsx`) and `TurnkeyProvider` (`src/providers/index.tsx`) above it.
 *
 * Rules for adapters:
 * - A factory runs once, during render, also on the server. It must not touch `window`, `localStorage` or the network at creation.
 *   Start work in a method call. Read React state through the `ctx` getters at call time.
 * - A service whose mode is `off` is a service that rejects every method with `ServiceError("disabled")`.
 *
 * Identity (who is logged in) is derived here:
 * - `auth` live: from Turnkey (`ctx.turnkey()`): client state, auth state, wallets, the stored active wallet and the session marker.
 * - `auth` mock: from `auth.getSession()` and `wallet.getActive()` of the mock adapters, plus their `subscribe*` events.
 * Both write `ctx.identity`. After a change the provider invalidates the user-bound queries.
 */
import { useQueryClient, type QueryClient } from "@tanstack/react-query"
import { useTurnkey } from "@turnkey/react-wallet-kit"
import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react"
import { createPublicClient, type Chain, type PublicClient } from "viem"

import { networks } from "@/config/network"
import { createProxyTransport } from "@/lib/rpc-transport"

import { CHAIN_ID, NETWORK_KEY, STORAGE_KEYS, explorerAddressUrl, explorerTxUrl, networkFromStorageKey } from "../lib/constants"
import { fusionEnv } from "../lib/env"
import {
  classifyWallets,
  unavailableService,
  type AdapterContext,
  type IdentityState,
  type IdentityStore,
  type RawTurnkeyWallet,
  type ServiceFactory,
  type Services,
  type TurnkeyHandle,
} from "./contracts"
import { readActiveAddress } from "./chain/turnkey"
import { keys } from "./keys"
import { createLiveAlertsService } from "./live/alerts"
import { createLiveAuthService } from "./live/auth"
import { createLiveBookService } from "./live/book"
import { createLiveFaucetService } from "./live/faucet"
import { createLiveLendService } from "./live/lend"
import { createLiveLimitService } from "./live/limit"
import { createLiveMarketService } from "./live/market"
import { createLivePasskeyService } from "./live/passkey"
import { createLivePortfolioService } from "./live/portfolio"
import { createLiveSettingsService } from "./live/settings"
import { createLiveSwapService } from "./live/swap"
import { createLiveSystemService } from "./live/system"
import { createLiveWalletService } from "./live/wallet"
import { createLiveWatchlistService } from "./live/watchlist"
import { createMockAlertsService } from "./mock/alerts"
import { createMockAuthService } from "./mock/auth"
import { createMockBookService } from "./mock/book"
import { createMockFaucetService } from "./mock/faucet"
import { createMockLendService } from "./mock/lend"
import { createMockLimitService } from "./mock/limit"
import { createMockMarketService } from "./mock/market"
import { createMockPasskeyService } from "./mock/passkey"
import { createMockPortfolioService } from "./mock/portfolio"
import { createMockSettingsService } from "./mock/settings"
import { createMockSwapService } from "./mock/swap"
import { createMockSystemService } from "./mock/system"
import { createMockWalletService } from "./mock/wallet"
import { createMockWatchlistService } from "./mock/watchlist"
import { getMode } from "./registry"
import { mapTxError } from "./steps"
import { ServiceError, SERVICE_NAMES, type Address, type ChainId, type Hex, type Network, type ServiceName } from "./types"

// ---------------------------------------------------------------------------------------------------------------
// Factories
// ---------------------------------------------------------------------------------------------------------------
type FactoryTable = { [K in ServiceName]: { live: ServiceFactory<Services[K]>; mock: ServiceFactory<Services[K]> } }

const FACTORIES: FactoryTable = {
  market: { live: createLiveMarketService, mock: createMockMarketService },
  book: { live: createLiveBookService, mock: createMockBookService },
  swap: { live: createLiveSwapService, mock: createMockSwapService },
  limit: { live: createLiveLimitService, mock: createMockLimitService },
  lend: { live: createLiveLendService, mock: createMockLendService },
  portfolio: { live: createLivePortfolioService, mock: createMockPortfolioService },
  wallet: { live: createLiveWalletService, mock: createMockWalletService },
  auth: { live: createLiveAuthService, mock: createMockAuthService },
  passkey: { live: createLivePasskeyService, mock: createMockPasskeyService },
  watchlist: { live: createLiveWatchlistService, mock: createMockWatchlistService },
  alerts: { live: createLiveAlertsService, mock: createMockAlertsService },
  faucet: { live: createLiveFaucetService, mock: createMockFaucetService },
  settings: { live: createLiveSettingsService, mock: createMockSettingsService },
  system: { live: createLiveSystemService, mock: createMockSystemService },
}

function buildService<K extends ServiceName>(name: K, ctx: AdapterContext): Services[K] {
  const mode = getMode(name)
  if (mode === "off") return unavailableService<Services[K]>(name, "disabled")
  const factory = FACTORIES[name][mode] as ServiceFactory<Services[K]>
  return factory(ctx)
}

function buildAll(ctx: AdapterContext): Services {
  const out = {} as Record<ServiceName, unknown>
  for (const name of SERVICE_NAMES) out[name] = buildService(name, ctx)
  return out as unknown as Services
}

// ---------------------------------------------------------------------------------------------------------------
// Identity store
// ---------------------------------------------------------------------------------------------------------------
const INITIAL_IDENTITY: IdentityState = { status: "loading", activeAddress: null, accountKey: null }

function safeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

function readMarker(): boolean {
  const s = safeStorage()
  try {
    return !!s && s.getItem(STORAGE_KEYS.sessionMarker) !== null
  } catch {
    return false
  }
}
function writeMarker(accountKey: string | null): void {
  try {
    safeStorage()?.setItem(STORAGE_KEYS.sessionMarker, JSON.stringify({ accountKey, at: Date.now() }))
  } catch {
    /* storage is blocked: the "session ended" dialog will not show */
  }
}
function clearMarker(): void {
  try {
    safeStorage()?.removeItem(STORAGE_KEYS.sessionMarker)
  } catch {
    /* ignore */
  }
}

function createIdentityStore(): IdentityStore {
  let state = INITIAL_IDENTITY
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    set(patch) {
      const next = { ...state, ...patch }
      if (next.status === state.status && next.activeAddress === state.activeAddress && next.accountKey === state.accountKey) return
      state = next
      listeners.forEach((l) => l())
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    markExplicitLogout() {
      clearMarker()
    },
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Network and RPC
// ---------------------------------------------------------------------------------------------------------------
function readNetwork(): Network {
  try {
    const stored = networkFromStorageKey(safeStorage()?.getItem(STORAGE_KEYS.network))
    if (stored) return stored
  } catch {
    /* ignore */
  }
  return fusionEnv.NETWORK
}

const rpcClients = new Map<Network, PublicClient>()
function rpcClientFor(network: Network): PublicClient {
  const cached = rpcClients.get(network)
  if (cached) return cached
  const key = NETWORK_KEY[network]
  const client = createPublicClient({
    chain: networks[key].viemChain as unknown as Chain,
    transport: createProxyTransport(key),
  }) as PublicClient
  rpcClients.set(network, client)
  return client
}

// ---------------------------------------------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------------------------------------------
interface ServicesContextValue {
  services: Services
  ctx: AdapterContext
}

const ServicesContext = createContext<ServicesContextValue | null>(null)

function useContextValue(): ServicesContextValue {
  const value = useContext(ServicesContext)
  if (!value) throw new Error("useServices() needs <ServicesProvider> above it.")
  return value
}

/** All services. */
export function useServices(): Services {
  return useContextValue().services
}

/** One service. Hooks in `src/fusion/data/hooks/` call this. UI components call the hooks. */
export function useService<K extends ServiceName>(name: K): Services[K] {
  return useContextValue().services[name]
}

/** The adapter context. For the data layer only. */
export function useAdapterContext(): AdapterContext {
  return useContextValue().ctx
}

const SERVER_IDENTITY: IdentityState = INITIAL_IDENTITY

/** Who is logged in. Re-renders on change. */
export function useIdentity(): IdentityState {
  const { ctx } = useContextValue()
  return useSyncExternalStore(ctx.identity.subscribe, ctx.identity.get, () => SERVER_IDENTITY)
}

export function useActiveAddress(): Address | null {
  return useIdentity().activeAddress
}

/** The Main wallet address. Keys the watchlist, alerts and presets. */
export function useAccountKey(): Address | null {
  return useIdentity().accountKey
}

export function useIsLoggedIn(): boolean {
  return useIdentity().status === "loggedIn"
}

/** The network the device chose. Stable for the page life (a switch reloads the page). */
export function useNetwork(): Network {
  return useContextValue().ctx.getNetwork()
}

// ---------------------------------------------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------------------------------------------
const LOADING_TIMEOUT_MS = 10_000

function userBoundKeys() {
  return [keys.wallet.all, keys.auth.all, keys.passkey.all, keys.watchlist.all, keys.alerts.all, keys.settings.all] as const
}

export function ServicesProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const turnkey = useTurnkey()

  // Latest values for the ctx getters.
  const turnkeyRef = useRef<TurnkeyHandle>(turnkey)
  turnkeyRef.current = turnkey
  const queryClientRef = useRef<QueryClient>(queryClient)
  queryClientRef.current = queryClient

  const holder = useRef<ServicesContextValue | null>(null)
  const turnkeyListeners = useRef(new Set<() => void>())

  if (!holder.current) {
    const identity = createIdentityStore()
    const network = readNetwork()
    const listeners = turnkeyListeners.current

    const ctx: AdapterContext = {
      getActiveAddress: () => identity.get().activeAddress,
      getAccountKey: () => identity.get().accountKey,
      getNetwork: () => network,
      getChainId: () => CHAIN_ID[network] as ChainId,
      async signTransaction(unsigned: Hex, signer?: Address): Promise<Hex> {
        const tk = turnkeyRef.current
        const active = identity.get().activeAddress
        if (!active || String(tk.authState) !== "authenticated") throw new ServiceError("unauthenticated", "Log in to sign a transaction.")
        // A plan signs with the wallet it was built for. Another wallet became active in between: sign nothing.
        if (signer && signer.toLowerCase() !== active.toLowerCase()) {
          throw new ServiceError("unauthenticated", "The active wallet changed. Nothing was sent.", { retryable: false })
        }
        const walletAccount = tk.wallets
          .flatMap((w) => ("accounts" in w ? w.accounts : []))
          .find((a) => a.address.toLowerCase() === active.toLowerCase())
        if (!walletAccount) throw new ServiceError("not_found", "The active wallet is not in the session.")
        try {
          const signed = await tk.signTransaction({
            unsignedTransaction: unsigned,
            transactionType: "TRANSACTION_TYPE_ETHEREUM",
            walletAccount,
          })
          return (signed.startsWith("0x") ? signed : `0x${signed}`) as Hex
        } catch (e) {
          throw mapTxError(e)
        }
      },
      get rpc() {
        return rpcClientFor(network)
      },
      rpcFor: rpcClientFor,
      get queryClient() {
        return queryClientRef.current
      },
      turnkey: () => turnkeyRef.current,
      onTurnkeyChange(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      identity,
      explorerTxUrl: (hash) => explorerTxUrl(network, hash),
      explorerAddressUrl: (address) => explorerAddressUrl(network, address),
    }
    holder.current = { ctx, services: buildAll(ctx) }
  }

  const { ctx, services } = holder.current

  // Tell the live adapters when Turnkey changes.
  useEffect(() => {
    turnkeyListeners.current.forEach((l) => l())
  }, [turnkey.clientState, turnkey.authState, turnkey.session?.userId, turnkey.user, turnkey.wallets])

  // Identity, live auth: derive from Turnkey.
  useEffect(() => {
    if (getMode("auth") !== "live") return
    const clientState = String(turnkey.clientState)
    const authed = String(turnkey.authState) === "authenticated"
    const wallets = turnkey.wallets.filter((w) => "accounts" in w) as unknown as RawTurnkeyWallet[]
    const list = classifyWallets(wallets)
    const main = list.find((w) => w.kind === "main") ?? null
    // Same source as `wallet.getActive()`: the per-account map first, so a second account on this device keeps its own wallet.
    const stored = readActiveAddress(main?.address ?? null)
    const active = list.find((w) => stored && w.address.toLowerCase() === stored.toLowerCase()) ?? main

    if (clientState === "loading" || clientState === "undefined") {
      ctx.identity.set({ status: "loading" })
      return
    }
    if (authed) {
      if (!main) {
        ctx.identity.set({ status: "loading", activeAddress: null, accountKey: null })
        return
      }
      writeMarker(main.address)
      ctx.identity.set({ status: "loggedIn", activeAddress: active?.address ?? main.address, accountKey: main.address })
      return
    }
    ctx.identity.set({ status: readMarker() ? "expired" : "loggedOut", activeAddress: null, accountKey: null })
  }, [ctx, turnkey.clientState, turnkey.authState, turnkey.wallets])

  // The Turnkey client can stay in "loading" with dummy values. After 10 s the app treats the user as logged out.
  useEffect(() => {
    if (getMode("auth") !== "live") return
    const t = setTimeout(() => {
      if (ctx.identity.get().status === "loading") ctx.identity.set({ status: "loggedOut" })
    }, LOADING_TIMEOUT_MS)
    return () => clearTimeout(t)
  }, [ctx])

  // Identity, mock auth: derive from the mock adapters.
  useEffect(() => {
    if (getMode("auth") === "live") return
    let cancelled = false
    const sync = async () => {
      try {
        const session = await services.auth.getSession()
        const active = session.status === "loggedIn" ? await services.wallet.getActive() : null
        if (cancelled) return
        ctx.identity.set({ status: session.status, activeAddress: active?.address ?? null, accountKey: session.accountKey })
      } catch {
        if (!cancelled) ctx.identity.set({ status: "loggedOut", activeAddress: null, accountKey: null })
      }
    }
    void sync()
    const offSession = services.auth.subscribeSession(() => void sync())
    const offWallet = services.wallet.subscribe(() => void sync())
    return () => {
      cancelled = true
      offSession()
      offWallet()
    }
  }, [ctx, services])

  // After an identity change, refresh the queries that belong to the user.
  const identity = useIdentity2(ctx)
  const lastKey = useRef<string>("")
  useEffect(() => {
    const k = `${identity.status}|${identity.activeAddress ?? ""}|${identity.accountKey ?? ""}`
    if (lastKey.current && lastKey.current !== k) {
      for (const key of userBoundKeys()) void queryClient.invalidateQueries({ queryKey: key })
    }
    lastKey.current = k
  }, [identity, queryClient])

  const value = useMemo(() => ({ ctx, services }), [ctx, services])
  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>
}

/** `useIdentity` before the context exists (inside the provider body). */
function useIdentity2(ctx: AdapterContext): IdentityState {
  return useSyncExternalStore(ctx.identity.subscribe, ctx.identity.get, () => SERVER_IDENTITY)
}
