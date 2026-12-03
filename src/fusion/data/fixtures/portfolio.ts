/**
 * Portfolio fixtures. Mock mode only. Live mode never reads this file.
 *
 * Numbers to check against the boards (G-Portfolio, N-Portfolio-Tables):
 *   MON 2,480.00 at 0.034336 is about $85.15. USDC 312.40 at 0.999926 is $312.38. Net worth $397.53 (account pill on every board).
 *   History: 4 hour step from 24 Sep 00:00 UTC. 1D is 7 points, 1W is 43, All is 72. The last point is the net worth.
 * Addresses of MON, WMON, USDC and USDT0 are the real mainnet ones (src/config/tokens.ts). The other tokens are mock rows and use
 * made up addresses that start with 0x00000000000000000000000000000000000c.
 */
import type { Address, Hex } from "../types"

export interface FixtureToken {
  symbol: string
  name: string
  address: Address
  decimals: number
  logoUrl: string | null
  isNative: boolean
  /** USD. `null` for the test tokens (no value). */
  price: number | null
  isTest: boolean
}

const CMC = (id: number) => `https://s2.coinmarketcap.com/static/img/coins/64x64/${id}.png`

export const FIXTURE_TOKENS: Record<string, FixtureToken> = {
  MON: { symbol: "MON", name: "Monad", address: "0x0000000000000000000000000000000000000000", decimals: 18, logoUrl: CMC(30495), isNative: true, price: 0.034336, isTest: false },
  USDC: { symbol: "USDC", name: "USD Coin", address: "0x754704Bc059F8C67012fEd69BC8A327a5aafb603", decimals: 6, logoUrl: CMC(3408), isNative: false, price: 0.999926, isTest: false },
  WMON: { symbol: "WMON", name: "Wrapped MON", address: "0x3bd359C1119dA7Da1D913D1C4D2B7c461115433A", decimals: 18, logoUrl: CMC(30495), isNative: false, price: 0.034336, isTest: false },
  USDT0: { symbol: "USDT0", name: "LayerZero USDT", address: "0xe7cd86e13AC4309349F30B3435a9d337750fC82D", decimals: 6, logoUrl: CMC(825), isNative: false, price: 1.000065, isTest: false },
  CHOG: { symbol: "CHOG", name: "Chog", address: "0x00000000000000000000000000000000000c0001", decimals: 18, logoUrl: null, isNative: false, price: 0.002498, isTest: false },
  APR: { symbol: "APR", name: "Apriori", address: "0x00000000000000000000000000000000000c0002", decimals: 18, logoUrl: null, isNative: false, price: 0.13691, isTest: false },
  shMON: { symbol: "shMON", name: "Shmonad MON", address: "0x00000000000000000000000000000000000c0003", decimals: 18, logoUrl: null, isNative: false, price: 0.048831, isTest: false },
  gMON: { symbol: "gMON", name: "Governance MON", address: "0x00000000000000000000000000000000000c0004", decimals: 18, logoUrl: null, isNative: false, price: 0.026231, isTest: false },
}

export interface FixtureHolding {
  symbol: string
  /** What the wallet holds and the ticket can spend. */
  available: number
  /**
   * Funds held by open limit orders (the board story of the scenario). The row total is `available` plus this. The portfolio mock reads only the
   * total from here: "in orders" comes from the shared limit store when the limit service is a mock, and is zero when it is off.
   */
  inOrders?: number
}

/** The default wallet of the boards: MON and USDC. */
export const BASE_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 2480 },
  { symbol: "USDC", available: 312.4 },
]

/** Scenario `wmon`: T-OrderStates sells 1,000 WMON, so the wallet holds it. */
export const WMON_HOLDINGS: readonly FixtureHolding[] = [...BASE_HOLDINGS, { symbol: "WMON", available: 1000 }]

/**
 * Scenario `inorders` (N-Portfolio-Tables `order: open`): the market buy happened (100 USDC became 2,903.70 WMON) and a limit buy rests
 * with 100.00 USDC. The board row shows 212.40 USDC and "100.00 in orders", so the row total is 212.40 (112.40 free plus 100.00 in
 * orders). Net worth $397.24 counts the whole row. A cancel frees the 100.00: the row stays at 212.40 and "in orders" goes away.
 */
export const IN_ORDERS_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 2480 },
  { symbol: "USDC", available: 112.4, inOrders: 100 },
  { symbol: "WMON", available: 2903.7 },
]

/**
 * Scenario `partial` (`order: partial`): 40% filled. 40.00 USDC became 1,212.12 WMON. 60.00 USDC still rests. The row total is
 * 172.40 (112.40 free plus 60.00 in orders), as on the board. After a cancel the row stays at 172.40.
 */
export const PARTIAL_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 2480 },
  { symbol: "USDC", available: 112.4, inOrders: 60 },
  { symbol: "WMON", available: 4115.82 },
]

/**
 * Scenarios `funds-placed`, `funds-partial` and `funds-filled` (N-Limit-OrderFunds-Portfolio `funds: placed | partial | filled`). That
 * board tells another story than N-Portfolio-Tables: the wallet starts with MON and 312.40 USDC and has no market buy.
 * Placed: USDC 312.40 with 100.00 in orders. Partial (40%): USDC 272.40 with 60.00 in orders and WMON 1,212.12. Filled: USDC 212.40
 * and WMON 3,030.30.
 */
export const FUNDS_PLACED_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 2480 },
  { symbol: "USDC", available: 212.4, inOrders: 100 },
]
export const FUNDS_PARTIAL_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 2480 },
  { symbol: "USDC", available: 212.4, inOrders: 60 },
  { symbol: "WMON", available: 1212.12 },
]
export const FUNDS_FILLED_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 2480 },
  { symbol: "USDC", available: 212.4 },
  { symbol: "WMON", available: 3030.3 },
]

/** Scenario `cancelled` (`order: cancelled`): the limit order was cancelled. The USDC row stays at 212.40 and "in orders" goes away. */
export const CANCELLED_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 2480 },
  { symbol: "USDC", available: 212.4 },
  { symbol: "WMON", available: 2903.7 },
]

/** Scenario `partial-cancelled`: a partial fill and then a cancel. USDC 172.40 with no "in orders", WMON 4,115.82. */
export const PARTIAL_CANCELLED_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 2480 },
  { symbol: "USDC", available: 172.4 },
  { symbol: "WMON", available: 4115.82 },
]

/**
 * The wallet moves that a scenario already holds because its limit order was part filled or filled. The portfolio mock follows the shared
 * limit store (mock/portfolio.ts), so it takes the store's fill deltas minus these, never twice. Keys are scenario names, then symbols.
 * `partial`, `funds-partial` and `partial-cancelled` hold the 40 percent fill (40.00 USDC became 1,212.12 WMON). `funds-filled` holds the full one.
 */
export const SCENARIO_FILL_DELTAS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  partial: { USDC: -40, WMON: 1212.12 },
  "funds-partial": { USDC: -40, WMON: 1212.12 },
  "partial-cancelled": { USDC: -40, WMON: 1212.12 },
  "funds-filled": { USDC: -100, WMON: 3030.3 },
}

/**
 * Scenario `many` (N-Portfolio-Tables `tokens: many`): the `inorders` wallet plus CHOG and APR. Five tokens, so the breakdown
 * shows the top 3 and "Other +2". USDT0, shMON and gMON stay in the fixtures for tests that want more tokens.
 */
export const MANY_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 2480 },
  { symbol: "USDC", available: 112.4, inOrders: 100 },
  { symbol: "WMON", available: 2903.7 },
  { symbol: "CHOG", available: 1000 },
  { symbol: "APR", available: 10 },
]

export const LOW_GAS_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 0 },
  { symbol: "USDC", available: 312.4 },
]
export const LOW_MON_HOLDINGS: readonly FixtureHolding[] = [
  { symbol: "MON", available: 0.1 },
  { symbol: "USDC", available: 312.4 },
]
export const ZERO_HOLDINGS: readonly FixtureHolding[] = [{ symbol: "MON", available: 0 }]

/** Scenario `testtokens`: after a faucet claim. Test tokens have no price, so they never count toward the net worth. */
export const TEST_TOKEN_BALANCES: ReadonlyArray<{ symbol: string; name: string; address: Address; decimals: number; balance: number }> = [
  { symbol: "tWMON2", name: "Test Wrapped MON v2", address: "0xd4dC72cFdcAcdBc76921Df85DcC356eE499D67f6", decimals: 18, balance: 1000 },
  { symbol: "tUSDC2", name: "Test USDC v2", address: "0x0e2876798e08664893e6d7DEB04fd343860c248e", decimals: 6, balance: 1000 },
]

// ---------------------------------------------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------------------------------------------
/** Seconds. 24 Sep 2026 00:00 UTC. */
export const HISTORY_T0 = 1790208000
/** Seconds. 4 hours. */
export const HISTORY_STEP = 14400
/** Points for each range. */
export const HISTORY_POINTS = { "1d": 7, "1w": 43, all: 72 } as const
/** WMON 4 hour closes, the same series as the Trade chart. MON and WMON rows follow it. The last close is 0.034336. */
export const HISTORY_CLOSES: readonly number[] = [0.026084,0.026466,0.02607,0.026922,0.027416,0.02712,0.027054,0.027979,0.028502,0.0277,0.028501,0.028766,0.028515,0.028972,0.029071,0.02914,0.028708,0.029144,0.028629,0.029224,0.029177,0.02852,0.03114,0.030574,0.029798,0.030762,0.030776,0.032184,0.031504,0.03103,0.029592,0.031091,0.031674,0.029937,0.029264,0.029111,0.029159,0.029572,0.029908,0.030244,0.031459,0.03449,0.035809,0.034982,0.035399,0.035639,0.038083,0.036707,0.036683,0.036875,0.037003,0.038452,0.034777,0.035322,0.035023,0.033984,0.033861,0.034509,0.035869,0.036974,0.038063,0.037514,0.03662,0.036064,0.036838,0.036386,0.035333,0.035492,0.034611,0.03368,0.034175,0.034336]

// ---------------------------------------------------------------------------------------------------------------
// Orders and fills (the rows on N-Portfolio-Tables)
// ---------------------------------------------------------------------------------------------------------------
/** 6 Oct 2026 02:04 UTC, in ms. */
export const MARKET_BUY_TIME = (HISTORY_T0 + 12 * 86400 + 2 * 3600 + 4 * 60) * 1000
/** 6 Oct 2026 02:09 UTC, in ms. The limit buy was placed. */
export const LIMIT_BUY_TIME = MARKET_BUY_TIME + 5 * 60 * 1000
/** 6 Oct 2026 02:22 UTC, in ms. The limit buy filled 40%. */
export const LIMIT_FILL_TIME = MARKET_BUY_TIME + 18 * 60 * 1000

/** Shown as 0x7c1e…a94b on the board. */
export const MARKET_BUY_TX: Hex = "0x7c1e5d2f8a1c9b3e7d4f60a2c8e5b1d93f7a4c6e0b8d2f5a1c3e7b9d4f6aa94b"
