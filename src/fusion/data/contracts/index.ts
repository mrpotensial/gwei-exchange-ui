/** All service contracts. Import types and schemas from here. */
export * from "./context"
export * from "./market"
export * from "./book"
export * from "./swap"
export * from "./limit"
export * from "./lend"
export * from "./portfolio"
export * from "./wallet"
export * from "./auth"
export * from "./passkey"
export * from "./watchlist"
export * from "./alerts"
export * from "./faucet"
export * from "./settings"
export * from "./system"

import type { AlertsService } from "./alerts"
import type { AuthService } from "./auth"
import type { BookService } from "./book"
import type { FaucetService } from "./faucet"
import type { LendService } from "./lend"
import type { LimitService } from "./limit"
import type { MarketService } from "./market"
import type { PasskeyService } from "./passkey"
import type { PortfolioService } from "./portfolio"
import type { SettingsService } from "./settings"
import type { SwapService } from "./swap"
import type { SystemService } from "./system"
import type { WalletService } from "./wallet"
import type { WatchlistService } from "./watchlist"

/** Every service, by name. */
export interface Services {
  market: MarketService
  book: BookService
  swap: SwapService
  limit: LimitService
  lend: LendService
  portfolio: PortfolioService
  wallet: WalletService
  auth: AuthService
  passkey: PasskeyService
  watchlist: WatchlistService
  alerts: AlertsService
  faucet: FaucetService
  settings: SettingsService
  system: SystemService
}
