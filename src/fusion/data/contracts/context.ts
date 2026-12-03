/**
 * `AdapterContext`: what `ServicesProvider` gives to every adapter factory.
 *
 *   createLive<Svc>Service(ctx)   in src/fusion/data/live/<svc>.ts
 *   createMock<Svc>Service(ctx)   in src/fusion/data/mock/<svc>.ts
 *
 * An adapter is plain TypeScript, not a React hook. It reads React state (Turnkey, network) through the getters here.
 * The getters return the latest value on every call, so an adapter must call them at call time and never cache the result.
 */
import type { QueryClient } from "@tanstack/react-query"
import type { ClientContextType } from "@turnkey/react-wallet-kit"
import type { PublicClient } from "viem"

import { ServiceError, type Address, type ChainId, type Hex, type Network, type Unsubscribe } from "../types"

/** The latest `useTurnkey()` value. Use it in `auth`, `passkey` and `wallet` adapters only. */
export type TurnkeyHandle = ClientContextType

/**
 * Who is logged in. One store, written by `ServicesProvider` (from Turnkey, in live mode) or by the mock
 * `auth` and `wallet` adapters (in mock mode). UI reads it through `useIdentity()`.
 */
export interface IdentityState {
  /** "loading": the Turnkey client is not ready. "expired": the session ended while the user was logged in. */
  status: "loading" | "loggedOut" | "loggedIn" | "expired"
  /** The wallet the app uses now. `null` when logged out. */
  activeAddress: Address | null
  /** The Main wallet address. It keys the watchlist, alerts and presets. It does not change when the active wallet changes. */
  accountKey: Address | null
}

export interface IdentityStore {
  get(): IdentityState
  set(patch: Partial<IdentityState>): void
  subscribe(listener: () => void): Unsubscribe
  /** Call on an explicit log out. It clears the session marker, so the next load does not show "Your session ended." */
  markExplicitLogout(): void
}

export interface AdapterContext {
  /** The active wallet address, or `null` when logged out. */
  getActiveAddress(): Address | null
  /** The Main wallet address (the account key), or `null` when logged out. */
  getAccountKey(): Address | null
  /** The network the device chose. Switching reloads the page, so a value is stable for one page life. */
  getNetwork(): Network
  getChainId(): ChainId
  /**
   * Signs an unsigned, serialised EIP-1559 transaction through Turnkey (`useTurnkey().signTransaction`, session key, no prompt).
   * `signer` is the wallet the plan was built for: it must be the active wallet, or the call throws `ServiceError("unauthenticated")`.
   * Without `signer` it signs with the active wallet. Returns the signed transaction with the `0x` prefix.
   * Throws `ServiceError("unauthenticated")` with no session. Throws `ServiceError("user_rejected")` on a cancelled prompt.
   */
  signTransaction(unsignedTransaction: Hex, signer?: Address): Promise<Hex>
  /** viem public client over `/api/rpc` for the current network. */
  readonly rpc: PublicClient
  /**
   * viem public client over `/api/rpc` for a given network. Lend and faucet always use "mainnet":
   * test tokens, the pool and the aggregator exist on chain 143 only.
   */
  rpcFor(network: Network): PublicClient
  readonly queryClient: QueryClient
  /** The latest Turnkey client state and methods. Do not call it from a service that is not auth, passkey or wallet. */
  turnkey(): TurnkeyHandle
  /**
   * Fires when Turnkey state changes: client state, auth state, session, user or wallets. The `auth`, `passkey` and `wallet` live
   * adapters use it for `subscribeSession` and `subscribe`. Returns an unsubscribe function.
   */
  onTurnkeyChange(listener: () => void): Unsubscribe
  readonly identity: IdentityStore
  /** Explorer link for a transaction on the current network. */
  explorerTxUrl(txHash: string): string
  explorerAddressUrl(address: string): string
}

/** The shape of every adapter factory: `createLive<Svc>Service` and `createMock<Svc>Service`. */
export type ServiceFactory<S> = (ctx: AdapterContext) => S

/**
 * A service whose every method rejects with `ServiceError(code)`. `subscribe*` methods return a no-op unsubscribe function.
 * Used for a stub adapter (`not_implemented`) and for a service in mode `off` (`disabled`).
 * Properties that you assign to the returned object win over the rejecting default (see `Object.assign`).
 */
export function unavailableService<S extends object>(label: string, code: "not_implemented" | "disabled"): S {
  const target: Record<string | symbol, unknown> = {}
  return new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop]
      if (typeof prop === "symbol" || prop === "then" || prop === "toJSON") return undefined
      const noop = () => undefined
      if (prop.startsWith("subscribe") || prop === "onSessionExpired" || prop === "onTurnkeyChange") return () => noop
      return () => Promise.reject(new ServiceError(code, `${label}.${prop}() is ${code === "disabled" ? "disabled (mode off)" : "not implemented"}.`))
    },
  }) as S
}
