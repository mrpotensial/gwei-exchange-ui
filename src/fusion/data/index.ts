/**
 * Fusion data layer. One import path:
 *
 *   import { useMarketTokens, usePortfolioBalances, isEnabled, type MarketToken } from "@/fusion/data"
 *
 * UI calls hooks only. UI never calls `fetch`, a v1 hook or a service directly.
 */
export * from "./types"
export * from "./contracts"
export * from "./registry"
export * from "./keys"
export * from "./steps"
export { ServicesProvider, useServices, useService, useAdapterContext, useIdentity, useActiveAddress, useAccountKey, useIsLoggedIn, useNetwork } from "./ServicesProvider"

export * from "./hooks/_plan"
export * from "./hooks/market"
export * from "./hooks/book"
export * from "./hooks/swap"
export * from "./hooks/limit"
export * from "./hooks/lend"
export * from "./hooks/portfolio"
export * from "./hooks/wallet"
export * from "./hooks/auth"
export * from "./hooks/passkey"
export * from "./hooks/watchlist"
export * from "./hooks/alerts"
export * from "./hooks/faucet"
export * from "./hooks/settings"
export * from "./hooks/system"
