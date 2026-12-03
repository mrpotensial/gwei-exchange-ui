/**
 * Fusion constants: chains, explorers, lending rules, trading defaults, network features and device storage keys.
 *
 * Contract addresses are re-exported from `src/config`. Do not copy an address into this file.
 */
import { networks } from "@/config/network"

import type { FusionNetwork } from "./env"

// ---------------------------------------------------------------------------------------------------------------
// Contract addresses (re-exported from src/config, the single source)
// ---------------------------------------------------------------------------------------------------------------
export { CONTRACT_ADDRESSES, getDexAggregatorAddress, getRouterRegistryAddress } from "@/config/contracts"
export { LENDING_CONTRACTS, LENDING_RESERVES, POOL_ABI, PRICE_ORACLE_ABI, ERC20_ABI, getLendingReserve, getLendingReserveByAddress } from "@/config/lending"
export { FAUCET_TOKENS, MINTABLE_ERC20_ABI } from "@/config/faucet"
export { WMON_ADDRESSES, WMON_ADDRESS, NATIVE_ADDRESS } from "@/config/tokens"

// ---------------------------------------------------------------------------------------------------------------
// Chains and explorers
// ---------------------------------------------------------------------------------------------------------------
export const CHAIN_ID = { mainnet: 143, testnet: 10143 } as const satisfies Record<FusionNetwork, number>

/** The key of `networks` in `src/config/network.ts` for each Fusion network. */
export const NETWORK_KEY = { mainnet: "monad-mainnet", testnet: "monad-testnet" } as const satisfies Record<FusionNetwork, keyof typeof networks>

/** Explorer base URL for each chain id. Taken from `src/config/network.ts`. */
export const EXPLORER_URL = {
  143: networks["monad-mainnet"].explorerUrl,
  10143: networks["monad-testnet"].explorerUrl,
} as const

export function networkFromChainId(chainId: number): FusionNetwork | null {
  if (chainId === CHAIN_ID.mainnet) return "mainnet"
  if (chainId === CHAIN_ID.testnet) return "testnet"
  return null
}

export function explorerTxUrl(network: FusionNetwork, txHash: string): string {
  return `${EXPLORER_URL[CHAIN_ID[network]]}/tx/${txHash}`
}

export function explorerAddressUrl(network: FusionNetwork, address: string): string {
  return `${EXPLORER_URL[CHAIN_ID[network]]}/address/${address}`
}

/** Display names. Boards: the chip reads "Monad" on Mainnet and "Monad Testnet" on Testnet. */
export const NETWORK_LABEL = { mainnet: "Monad", testnet: "Monad Testnet" } as const satisfies Record<FusionNetwork, string>

/** Test tokens, the lending pool and the aggregator exist on chain 143 only (verified with eth_getCode). */
export const CONTRACTS_CHAIN_ID = CHAIN_ID.mainnet

// ---------------------------------------------------------------------------------------------------------------
// Aave v3.0 rules (health factor and liquidation)
// ---------------------------------------------------------------------------------------------------------------
export const AAVE_RULES = {
  /** A position can be liquidated below this health factor. */
  liquidationHealthFactor: 1.0,
  /** Close factor: the share of the debt that one liquidation can repay. */
  closeFactorDefault: 0.5,
  /** At or above this health factor the close factor is 0.5. Below it the close factor is 1.0. */
  closeFactorFullBelow: 0.95,
  closeFactorFull: 1.0,
} as const

/** Close factor for a health factor: 0.5 down to 0.95, then 1.0. Valid when the position can be liquidated (HF below 1.00). */
export function closeFactorFor(healthFactor: number): number {
  return healthFactor < AAVE_RULES.closeFactorFullBelow ? AAVE_RULES.closeFactorFull : AAVE_RULES.closeFactorDefault
}

/** Health factor tiers. Display rounds to 2 decimals before it picks a tier. */
export const HF_TIERS = { safe: 2.0, caution: 1.2, liquidatable: 1.0 } as const

/**
 * Reserve parameters in percent. Same numbers as `LENDING_RESERVES` in `src/config/lending.ts`
 * (ltv and liquidationThreshold in bps divided by 100; liquidationBonus is the bonus above 100%).
 * Check script: see docs/frontend/03-data-layer.md, section "Checks".
 */
export const RESERVE_PARAMS = {
  tWMON2: { ltv: 75, liquidationThreshold: 80, liquidationBonus: 5 },
  tUSDC2: { ltv: 80, liquidationThreshold: 85, liquidationBonus: 4 },
  tUSDT: { ltv: 80, liquidationThreshold: 85, liquidationBonus: 4 },
  tDAI: { ltv: 80, liquidationThreshold: 85, liquidationBonus: 4 },
  tWBTC: { ltv: 70, liquidationThreshold: 75, liquidationBonus: 10 },
  tWETH: { ltv: 75, liquidationThreshold: 80, liquidationBonus: 5 },
} as const satisfies Record<string, { ltv: number; liquidationThreshold: number; liquidationBonus: number }>

export const RESERVE_FACTOR_PERCENT = 10

/** Lend token amounts show 2 decimals; these reserves show more. */
export const LEND_DISPLAY_DECIMALS = { default: 2, tWETH: 4, tWBTC: 6 } as const

// ---------------------------------------------------------------------------------------------------------------
// Owner choices. Both behaviours are built behind these constants. Today's behaviour is set (owner: "nothing yet").
// ---------------------------------------------------------------------------------------------------------------

/**
 * Approval model (APP-MAP-03-05 question 3).
 * "exact": approve the exact amount of each trade. Every trade is approve plus swap (2 signatures).
 * "standing": approve once with a large allowance. Later trades are 1 transaction.
 * Owner answer (2026-10-08): "nothing yet", so the app keeps today's behaviour ("exact"). `swap.plan()` and `lend.plan*()` read this constant.
 */
export const APPROVAL_MODE: "exact" | "standing" = "exact"

/**
 * Swap output for native MON (CHAIN-AND-WS question 2).
 * "unwrap": a swap to MON adds an unwrap step, so the user receives MON (up to 3 signatures).
 * "wmon": a swap to MON delivers WMON and the app offers "Unwrap to MON".
 * Owner answer (2026-10-08): "nothing yet", so the app keeps today's behaviour ("wmon"). `swap.plan()` reads this constant.
 */
export const NATIVE_OUT: "unwrap" | "wmon" = "wmon"

export type NetworkFeature = "market" | "book" | "swap" | "limit" | "lend" | "faucet" | "wallet"

/**
 * Which features work on each network. Owner answer (2026-10-08): no Testnet contracts will be built for now.
 * No Gwei contract exists on chain 10143, so swap, lend and claims cannot run there.
 * Claims always run on chain 143 (test tokens are on Mainnet). The Faucet tab still shows on both networks
 * (BUILD-CONTEXT section 3). `faucet: false` on Testnet means the claim does not follow the network chip.
 * `limit` follows `swap` once the Gwei limit order service exists.
 */
export const NETWORK_FEATURES: Record<FusionNetwork, Record<NetworkFeature, boolean>> = {
  mainnet: { market: true, book: true, swap: true, limit: true, lend: true, faucet: true, wallet: true },
  testnet: { market: true, book: true, swap: false, limit: true, lend: false, faucet: false, wallet: true },
}

export function isNetworkFeatureEnabled(network: FusionNetwork, feature: NetworkFeature): boolean {
  return NETWORK_FEATURES[network][feature]
}

// ---------------------------------------------------------------------------------------------------------------
// Trading defaults
// ---------------------------------------------------------------------------------------------------------------
/** The quote refreshes every 10 s (`useSwapQuote` today). */
export const QUOTE_REFRESH_MS = 10_000
/** Debounce for amount input before a quote request. */
export const QUOTE_DEBOUNCE_MS = 300
export const DEFAULT_SLIPPAGE_BPS = 50
/** Max price impact. Above it the order button is off and reads "Price impact above 5% max". */
export const DEFAULT_MAX_PRICE_IMPACT_BPS = 500
/** Above this impact the ticket shows a warning row. The button stays on. */
export const PRICE_IMPACT_WARN_BPS = 100
/** Slippage preset chips in the popover. */
export const SLIPPAGE_PRESETS_BPS = [10, 50, 100] as const
/** Custom slippage above this shows the front-running warning. */
export const SLIPPAGE_WARN_BPS = 500
/** Quick buy default amount, in MON. */
export const QUICK_BUY_DEFAULT_AMOUNT = "0.5"
export const QUICK_BUY_PRESETS = ["0.1", "0.5", "1", "5"] as const
/** Quick buy limits are read-only constants (APP-MAP-01-02, section 1.4). */
export const QUICK_BUY_SLIPPAGE_BPS = 100
export const QUICK_BUY_MAX_PRICE_IMPACT_BPS = 500
/** Max on a MON pay token keeps this amount for network fees. */
export const MON_FEE_RESERVE = "0.01"
/** Swap deadline from the time the transaction is built. */
export const SWAP_DEADLINE_SECONDS = 20 * 60

// ---------------------------------------------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------------------------------------------
/** After this time without a receipt the plan runner marks the plan slow ("Still confirming"). It keeps waiting. */
export const TX_CONFIRM_SLOW_MS = 60_000
/** After this time the plan runner returns the outcome "pending". The transaction may still confirm. */
export const TX_CONFIRM_HARD_MS = 5 * 60_000
export const TX_RECEIPT_POLL_MS = 1_000
/** Standing approval amount (2^256 - 1) when `APPROVAL_MODE` is "standing". */
export const MAX_UINT256 = (BigInt(1) << BigInt(256)) - BigInt(1)

// ---------------------------------------------------------------------------------------------------------------
// Product limits
// ---------------------------------------------------------------------------------------------------------------
export const ALERTS_LIMIT = 20
export const WALLET_NAME_MIN = 1
export const WALLET_NAME_MAX = 24
export const SAVED_ACCOUNTS_MAX = 5
/** Undo window for a removed saved account or alert, in ms. */
export const UNDO_WINDOW_MS = 5_000
export const OTP_LENGTH = 6
export const OTP_RESEND_SECONDS = 60
export const MARKETS_PAGE_SIZE = 13
export const MARKETS_FETCH_LIMIT = 100

// ---------------------------------------------------------------------------------------------------------------
// Device storage keys (one list, so no two modules pick the same key)
// ---------------------------------------------------------------------------------------------------------------
export const STORAGE_KEYS = {
  /** Same key as v1 `networkStore`. Values are `NetworkKey` strings ("monad-mainnet", "monad-testnet"). */
  network: "gwei-selected-network",
  quickBuyAmount: "gwei-quickbuy-amount",
  tradingMode: "gwei_trading_mode",
  orderType: "gwei_order_type",
  bookPanelOpen: "gwei-trade-panel",
  marketColumns: "gwei-market-columns",
  recentTokens: "gwei-recent-tokens",
  recentPairs: "gwei-recent-pairs",
  lastPair: "gwei-last-pair",
  hideBalances: "gwei-hide-balances",
  presets: "fusion:presets",
  walletNames: "fusion:wallet-names",
  activeWallet: "fusion:active-wallet",
  sessionMarker: "fusion:session-marker",
  savedAccounts: "gwei_exchange_saved_accounts",
  watchlist: "coinFavorites",
  returnTo: "fusion:return-to",
  /** Dev only. JSON `{ service: mode }`, key "*" sets all. */
  devData: "fusion:data",
  /** Dev only. JSON `{ service: scenario }`. */
  devScenario: "fusion:scenario",
} as const

export function networkFromStorageKey(value: string | null | undefined): FusionNetwork | null {
  if (value === "monad-mainnet") return "mainnet"
  if (value === "monad-testnet") return "testnet"
  return null
}
