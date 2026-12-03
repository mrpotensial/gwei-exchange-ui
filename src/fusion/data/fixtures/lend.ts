/**
 * Lend fixtures. Mock mode only. Live mode never reads this file.
 *
 * Sources:
 * - Reserve addresses and parameters: `LENDING_RESERVES` in src/config/lending.ts (re-exported by lib/constants).
 * - Reserve sizes, wallet and example rates: design-v2/brief/lend-v2-example-rates.json and gwei-v2-data.json.
 * - Example positions: design-v2/docs/07-lend.md ("Shared engine and state keys").
 *
 * Numbers to check against the boards (L2-Lend, N-Lend-Debt, N-Lend-Risk):
 *   500 tWMON2 at $0.50 is $250.00 supplied. LT 80% and LTV 75% give "Can borrow" $187.50.
 *   Borrow 100 tUSDC2: health factor 250 x 0.8 / 100 = 2.00, can borrow $87.50.
 *   Borrow 175 tUSDC2: 200 / 175 = 1.14, can borrow $12.50.
 *   tWMON2 oracle $0.42: collateral $210.00, 168 / 175 = 0.96.
 */
import { LENDING_RESERVES, RESERVE_FACTOR_PERCENT } from "../../lib/constants"
import type { Address } from "../types"

/** Generated from design-v2/brief/lend-apy-example.json. Rows: [t seconds, supplyApy, borrowApy, utilization]. 4 hour step, 30 days. EXAMPLE data. */
export const RATE_HISTORY_EXAMPLE: ReadonlyArray<readonly [number, number, number, number]> = [
  [1788638400, 0.788, 2.088, 41.77],
  [1788652800, 0.818, 2.129, 42.57],
  [1788667200, 0.829, 2.142, 42.85],
  [1788681600, 0.845, 2.163, 43.27],
  [1788696000, 0.847, 2.166, 43.32],
  [1788710400, 0.883, 2.213, 44.27],
  [1788724800, 0.974, 2.324, 46.47],
  [1788739200, 1.035, 2.394, 47.89],
  [1788753600, 1.116, 2.49, 49.8],
  [1788768000, 1.165, 2.542, 50.84],
  [1788782400, 1.219, 2.6, 51.99],
  [1788796800, 1.261, 2.644, 52.89],
  [1788811200, 1.223, 2.604, 52.07],
  [1788825600, 1.303, 2.688, 53.77],
  [1788840000, 1.357, 2.746, 54.91],
  [1788854400, 1.408, 2.795, 55.89],
  [1788868800, 1.35, 2.738, 54.75],
  [1788883200, 1.304, 2.689, 53.78],
  [1788897600, 1.301, 2.687, 53.73],
  [1788912000, 1.316, 2.702, 54.05],
  [1788926400, 1.359, 2.748, 54.96],
  [1788940800, 1.378, 2.766, 55.33],
  [1788955200, 1.417, 2.804, 56.08],
  [1788969600, 1.391, 2.778, 55.57],
  [1788984000, 1.409, 2.796, 55.93],
  [1788998400, 1.424, 2.811, 56.21],
  [1789012800, 1.383, 2.771, 55.42],
  [1789027200, 1.456, 2.841, 56.83],
  [1789041600, 1.458, 2.843, 56.87],
  [1789056000, 1.486, 2.87, 57.4],
  [1789070400, 1.421, 2.808, 56.15],
  [1789084800, 1.36, 2.749, 54.97],
  [1789099200, 1.329, 2.716, 54.33],
  [1789113600, 1.314, 2.7, 53.99],
  [1789128000, 1.332, 2.719, 54.37],
  [1789142400, 1.33, 2.717, 54.34],
  [1789156800, 1.301, 2.686, 53.72],
  [1789171200, 1.256, 2.639, 52.78],
  [1789185600, 1.241, 2.623, 52.45],
  [1789200000, 1.305, 2.69, 53.81],
  [1789214400, 1.275, 2.658, 53.17],
  [1789228800, 1.298, 2.683, 53.67],
  [1789243200, 1.329, 2.716, 54.32],
  [1789257600, 1.278, 2.662, 53.23],
  [1789272000, 1.305, 2.691, 53.81],
  [1789286400, 1.388, 2.776, 55.51],
  [1789300800, 1.314, 2.7, 54.01],
  [1789315200, 1.332, 2.719, 54.38],
  [1789329600, 1.359, 2.748, 54.96],
  [1789344000, 1.354, 2.743, 54.86],
  [1789358400, 1.413, 2.8, 56.01],
  [1789372800, 1.438, 2.824, 56.48],
  [1789387200, 1.394, 2.782, 55.63],
  [1789401600, 1.465, 2.85, 57.0],
  [1789416000, 1.514, 2.898, 57.95],
  [1789430400, 1.565, 2.947, 58.94],
  [1789444800, 1.628, 3.007, 60.13],
  [1789459200, 1.623, 3.003, 60.05],
  [1789473600, 1.602, 2.983, 59.65],
  [1789488000, 1.512, 2.896, 57.92],
  [1789502400, 1.519, 2.903, 58.06],
  [1789516800, 1.459, 2.844, 56.89],
  [1789531200, 1.407, 2.794, 55.87],
  [1789545600, 1.319, 2.705, 54.1],
  [1789560000, 1.251, 2.634, 52.67],
  [1789574400, 1.203, 2.583, 51.65],
  [1789588800, 1.229, 2.61, 52.19],
  [1789603200, 1.099, 2.469, 49.38],
  [1789617600, 1.011, 2.366, 47.33],
  [1789632000, 0.992, 2.345, 46.89],
  [1789646400, 1.011, 2.367, 47.34],
  [1789660800, 0.983, 2.333, 46.67],
  [1789675200, 0.858, 2.181, 43.62],
  [1789689600, 0.732, 2.015, 40.31],
  [1789704000, 0.718, 1.997, 39.94],
  [1789718400, 0.667, 1.921, 38.42],
  [1789732800, 0.606, 1.831, 36.63],
  [1789747200, 0.614, 1.842, 36.85],
  [1789761600, 0.618, 1.848, 36.97],
  [1789776000, 0.587, 1.803, 36.07],
  [1789790400, 0.561, 1.764, 35.28],
  [1789804800, 0.542, 1.735, 34.7],
  [1789819200, 0.558, 1.759, 35.19],
  [1789833600, 0.541, 1.732, 34.65],
  [1789848000, 0.524, 1.704, 34.08],
  [1789862400, 0.511, 1.681, 33.63],
  [1789876800, 0.445, 1.568, 31.36],
  [1789891200, 0.466, 1.604, 32.08],
  [1789905600, 0.476, 1.621, 32.43],
  [1789920000, 0.475, 1.619, 32.38],
  [1789934400, 0.411, 1.51, 30.19],
  [1789948800, 0.411, 1.511, 30.22],
  [1789963200, 0.436, 1.554, 31.08],
  [1789977600, 0.413, 1.513, 30.27],
  [1789992000, 0.416, 1.518, 30.37],
  [1790006400, 0.453, 1.581, 31.62],
  [1790020800, 0.424, 1.532, 30.64],
  [1790035200, 0.479, 1.627, 32.55],
  [1790049600, 0.499, 1.661, 33.23],
  [1790064000, 0.499, 1.661, 33.22],
  [1790078400, 0.513, 1.684, 33.69],
  [1790092800, 0.534, 1.72, 34.4],
  [1790107200, 0.538, 1.727, 34.54],
  [1790121600, 0.571, 1.779, 35.59],
  [1790136000, 0.546, 1.741, 34.82],
  [1790150400, 0.533, 1.719, 34.39],
  [1790164800, 0.562, 1.766, 35.32],
  [1790179200, 0.555, 1.756, 35.12],
  [1790193600, 0.525, 1.705, 34.09],
  [1790208000, 0.546, 1.741, 34.83],
  [1790222400, 0.579, 1.791, 35.82],
  [1790236800, 0.547, 1.742, 34.84],
  [1790251200, 0.496, 1.655, 33.11],
  [1790265600, 0.485, 1.636, 32.72],
  [1790280000, 0.473, 1.615, 32.31],
  [1790294400, 0.456, 1.588, 31.75],
  [1790308800, 0.486, 1.638, 32.76],
  [1790323200, 0.444, 1.566, 31.32],
  [1790337600, 0.468, 1.607, 32.15],
  [1790352000, 0.431, 1.545, 30.9],
  [1790366400, 0.432, 1.546, 30.92],
  [1790380800, 0.44, 1.559, 31.18],
  [1790395200, 0.459, 1.593, 31.85],
  [1790409600, 0.469, 1.61, 32.19],
  [1790424000, 0.465, 1.603, 32.06],
  [1790438400, 0.459, 1.593, 31.85],
  [1790452800, 0.457, 1.589, 31.79],
  [1790467200, 0.471, 1.612, 32.24],
  [1790481600, 0.466, 1.604, 32.08],
  [1790496000, 0.479, 1.627, 32.53],
  [1790510400, 0.503, 1.668, 33.36],
  [1790524800, 0.514, 1.687, 33.73],
  [1790539200, 0.55, 1.748, 34.95],
  [1790553600, 0.586, 1.801, 36.02],
  [1790568000, 0.668, 1.923, 38.45],
  [1790582400, 0.693, 1.96, 39.2],
  [1790596800, 0.7, 1.97, 39.41],
  [1790611200, 0.717, 1.995, 39.91],
  [1790625600, 0.755, 2.046, 40.93],
  [1790640000, 0.83, 2.144, 42.89],
  [1790654400, 0.859, 2.182, 43.64],
  [1790668800, 0.919, 2.259, 45.18],
  [1790683200, 1.04, 2.4, 48.0],
  [1790697600, 0.98, 2.33, 46.61],
  [1790712000, 0.997, 2.35, 47.0],
  [1790726400, 1.072, 2.438, 48.76],
  [1790740800, 1.151, 2.527, 50.55],
  [1790755200, 1.221, 2.602, 52.04],
  [1790769600, 1.258, 2.641, 52.82],
  [1790784000, 1.341, 2.729, 54.57],
  [1790798400, 1.402, 2.789, 55.78],
  [1790812800, 1.42, 2.807, 56.13],
  [1790827200, 1.576, 2.957, 59.14],
  [1790841600, 1.609, 2.989, 59.79],
  [1790856000, 1.595, 2.976, 59.52],
  [1790870400, 1.605, 2.985, 59.71],
  [1790884800, 1.606, 2.987, 59.73],
  [1790899200, 1.613, 2.993, 59.86],
  [1790913600, 1.492, 2.876, 57.53],
  [1790928000, 1.494, 2.878, 57.57],
  [1790942400, 1.562, 2.944, 58.88],
  [1790956800, 1.513, 2.896, 57.93],
  [1790971200, 1.519, 2.903, 58.06],
  [1790985600, 1.568, 2.95, 59.0],
  [1791000000, 1.6, 2.981, 59.61],
  [1791014400, 1.654, 3.03, 60.61],
  [1791028800, 1.542, 2.924, 58.48],
  [1791043200, 1.511, 2.895, 57.9],
  [1791057600, 1.484, 2.869, 57.38],
  [1791072000, 1.505, 2.889, 57.78],
  [1791086400, 1.543, 2.925, 58.5],
  [1791100800, 1.397, 2.784, 55.69],
  [1791115200, 1.453, 2.839, 56.78],
  [1791129600, 1.382, 2.77, 55.4],
  [1791144000, 1.425, 2.811, 56.22],
  [1791158400, 1.36, 2.749, 54.98],
  [1791172800, 1.388, 2.776, 55.52],
  [1791187200, 1.462, 2.848, 56.95],
  [1791201600, 1.464, 2.85, 56.99],
  [1791216000, 1.486, 2.871, 57.42],
  [1791230400, 1.537, 2.92, 58.4],
]

/** Generated from design-v2/brief/gwei-v2-data.json lend_detail_tWMON2.rate_history_7d. Rows: [t seconds, supplyApy, borrowApy, utilization]. Real near-zero rates. */
export const RATE_HISTORY_LIVE_7D: ReadonlyArray<readonly [number, number, number, number]> = [
  [1791205446, 0, 0.0012, 0.025],
  [1791206946, 0, 0.0012, 0.025],
  [1791208446, 0, 0.0012, 0.025],
  [1791209946, 0, 0.0012, 0.025],
  [1791211446, 0, 0.0012, 0.025],
  [1791212946, 0, 0.0012, 0.025],
  [1791214446, 0, 0.0012, 0.025],
  [1791215946, 0, 0.0012, 0.025],
  [1791217446, 0, 0.0012, 0.025],
  [1791218946, 0, 0.0012, 0.025],
  [1791220446, 0, 0.0012, 0.025],
  [1791221946, 0, 0.0012, 0.025],
  [1791223446, 0, 0.0012, 0.025],
  [1791224946, 0, 0.0012, 0.025],
  [1791226446, 0, 0.0012, 0.025],
  [1791227946, 0, 0.0012, 0.025],
  [1791229446, 0, 0.0012, 0.025],
  [1791230946, 0, 0.0012, 0.025],
  [1791232446, 0, 0.0012, 0.025],
  [1791233946, 0, 0.0012, 0.025],
  [1791235446, 0, 0.0012, 0.025],
  [1791236946, 0, 0.0012, 0.025],
  [1791238446, 0, 0.0012, 0.025],
  [1791239946, 0, 0.0012, 0.025],
  [1791241446, 0, 0.0012, 0.025],
  [1791242946, 0, 0.0012, 0.025],
  [1791244446, 0, 0.0012, 0.025],
  [1791245946, 0, 0.0012, 0.025],
  [1791247446, 0, 0.0012, 0.025],
  [1791248946, 0, 0.0012, 0.025],
  [1791250446, 0, 0.0012, 0.025],
  [1791251685, 0, 0.0012, 0.025],
  [1791253185, 0, 0.0012, 0.025],
  [1791254685, 0, 0.0012, 0.025],
  [1791256185, 0, 0.0012, 0.025],
  [1791257685, 0, 0.0012, 0.025],
  [1791259185, 0, 0.0012, 0.025],
  [1791260685, 0, 0.0012, 0.025],
  [1791262185, 0, 0.0012, 0.025],
  [1791263685, 0, 0.0012, 0.025],
]

/** Generated: tWMON2 interest model, 21 points (utilization 0 to 100 step 5). Percent. */
export const INTEREST_MODEL_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0],
  [5, 0.01125, 0.25],
  [10, 0.045, 0.5],
  [15, 0.10125, 0.75],
  [20, 0.18, 1],
  [25, 0.28125, 1.25],
  [30, 0.405, 1.5],
  [35, 0.55125, 1.75],
  [40, 0.72, 2],
  [45, 0.91125, 2.25],
  [50, 1.125, 2.5],
  [55, 1.36125, 2.75],
  [60, 1.62, 3],
  [65, 1.90125, 3.25],
  [70, 2.205, 3.5],
  [75, 2.53125, 3.75],
  [80, 2.88, 4],
  [85, 17.40375, 22.75],
  [90, 33.615, 41.5],
  [95, 51.51375, 60.25],
  [100, 71.1, 79],
]

// ---------------------------------------------------------------------------------------------------------------
// Reserves
// ---------------------------------------------------------------------------------------------------------------
export interface LendFixtureReserve {
  symbol: string
  name: string
  address: Address
  decimals: number
  /** The board token pack has a logo for these three. The others show the monogram circle. */
  logoUrl: string | null
  aTokenAddress: Address
  variableDebtTokenAddress: Address
  /** Percent. */
  ltv: number
  liquidationThreshold: number
  /** The bonus above 100%: 5 means a liquidator gets 105%. */
  liquidationBonus: number
  reserveFactor: number
  borrowingEnabled: boolean
  usageAsCollateralEnabled: boolean
  /** Oracle price in USD (config `oraclePrice`, 8 decimals). */
  priceUsd: number
  /** USD. "Total supplied" on the list: $1.00M, $55.00K, $700.00, $0.00, $5.00K, $175.02K. */
  totalSuppliedUsd: number
}

const TOTAL_SUPPLIED_USD: Record<string, number> = {
  tWMON2: 1_000_000,
  tUSDC2: 55_000,
  tUSDT: 700,
  tDAI: 0,
  tWBTC: 5_000,
  tWETH: 175_020,
}

const PACK_LOGOS = new Set(["tWMON2", "tUSDC2", "tUSDT"])

export const LEND_FIXTURE_RESERVES: readonly LendFixtureReserve[] = LENDING_RESERVES.map((r) => ({
  symbol: r.symbol,
  name: r.name,
  address: r.address,
  decimals: r.decimals,
  logoUrl: PACK_LOGOS.has(r.symbol) ? (r.logoUrl ?? null) : null,
  aTokenAddress: r.aTokenAddress,
  variableDebtTokenAddress: r.variableDebtTokenAddress,
  ltv: r.ltv / 100,
  liquidationThreshold: r.liquidationThreshold / 100,
  liquidationBonus: r.liquidationBonus / 100 - 100,
  reserveFactor: RESERVE_FACTOR_PERCENT,
  borrowingEnabled: r.borrowingEnabled,
  usageAsCollateralEnabled: r.usageAsCollateralEnabled,
  priceUsd: Number(r.oraclePrice ?? BigInt(0)) / 1e8,
  totalSuppliedUsd: TOTAL_SUPPLIED_USD[r.symbol] ?? 0,
}))

// ---------------------------------------------------------------------------------------------------------------
// Rates
// ---------------------------------------------------------------------------------------------------------------
export interface FixtureRates {
  /** Percent. */
  utilization: number
  supplyApy: number
  borrowApy: number
}

/** design-v2/brief/lend-v2-example-rates.json. The "Example data" chip shows with these. */
export const EXAMPLE_RATES: Record<string, FixtureRates> = {
  tWMON2: { utilization: 58.4, supplyApy: 1.54, borrowApy: 2.92 },
  tUSDC2: { utilization: 76.0, supplyApy: 2.6, borrowApy: 3.8 },
  tUSDT: { utilization: 64.0, supplyApy: 1.84, borrowApy: 3.2 },
  tDAI: { utilization: 0, supplyApy: 0, borrowApy: 0 },
  tWBTC: { utilization: 22.0, supplyApy: 0.22, borrowApy: 1.1 },
  tWETH: { utilization: 37.0, supplyApy: 0.62, borrowApy: 1.85 },
}

/** gwei-v2-data.json `lending_markets_testnet`: the real near-zero rates (scenario `live-rates`). USD borrowed is real too. */
export const LIVE_RATES: Record<string, FixtureRates & { totalBorrowedUsd: number }> = {
  tWMON2: { utilization: 0.025, supplyApy: 0, borrowApy: 0.0012, totalBorrowedUsd: 250 },
  tUSDC2: { utilization: 1.245, supplyApy: 0, borrowApy: 0.06, totalBorrowedUsd: 684.98 },
  tUSDT: { utilization: 0, supplyApy: 0, borrowApy: 0, totalBorrowedUsd: 0 },
  tDAI: { utilization: 0, supplyApy: 0, borrowApy: 0, totalBorrowedUsd: 0 },
  tWBTC: { utilization: 0, supplyApy: 0, borrowApy: 0, totalBorrowedUsd: 0 },
  tWETH: { utilization: 0, supplyApy: 0, borrowApy: 0, totalBorrowedUsd: 0 },
}

// ---------------------------------------------------------------------------------------------------------------
// Example positions
// ---------------------------------------------------------------------------------------------------------------
export interface FixtureHolding {
  /** Tokens. */
  supplied: number
  /** Tokens. */
  borrowed: number
  /** The collateral switch. */
  collateral: boolean
}

export interface FixturePosition {
  holdings: Record<string, FixtureHolding>
  /** Wallet balances in tokens. */
  wallet: Record<string, number>
  /** Oracle overrides in USD (scenario `liquidatable`). */
  prices?: Record<string, number>
}

const NONE: FixtureHolding = { supplied: 0, borrowed: 0, collateral: false }
const SUPPLY_500: FixtureHolding = { supplied: 500, borrowed: 0, collateral: true }

function wallet(overrides: Record<string, number> = {}): Record<string, number> {
  return { tWMON2: 1000, tUSDC2: 1000, tUSDT: 0, tDAI: 1000, tWBTC: 0, tWETH: 0, ...overrides }
}

export type PositionKey = "supply" | "debt" | "risk" | "new" | "off" | "whale" | "liquidatable"

export const FIXTURE_POSITIONS: Record<PositionKey, FixturePosition> = {
  /** L2-Lend `pos: supply`: 500.00 tWMON2 supplied as collateral, no debt. */
  supply: { holdings: { tWMON2: SUPPLY_500 }, wallet: wallet() },
  /** `pos: debt`: the same supply and a 100.00 tUSDC2 borrow. The wallet holds the borrowed amount on top. */
  debt: { holdings: { tWMON2: SUPPLY_500, tUSDC2: { ...NONE, borrowed: 100 } }, wallet: wallet({ tUSDC2: 1100 }) },
  /** `pos: risk`: a 175.00 tUSDC2 borrow. */
  risk: { holdings: { tWMON2: SUPPLY_500, tUSDC2: { ...NONE, borrowed: 175 } }, wallet: wallet({ tUSDC2: 1175 }) },
  /** `pos: new`: no test tokens, no supply, no debt. */
  new: { holdings: {}, wallet: wallet({ tWMON2: 0, tUSDC2: 0 }) },
  /** `pos: off`: the supply position with "Use as collateral" off. */
  off: { holdings: { tWMON2: { supplied: 500, borrowed: 0, collateral: false } }, wallet: wallet() },
  /** `pos: whale`: 10 tWETH supplied, 1,000 tUSDC2 in the wallet. */
  whale: { holdings: { tWETH: { supplied: 10, borrowed: 0, collateral: true } }, wallet: wallet({ tWMON2: 0 }) },
  /** The "Can be liquidated" tier: `risk` with the tWMON2 oracle at $0.42. Collateral $210.00, health factor 0.96. */
  liquidatable: {
    holdings: { tWMON2: SUPPLY_500, tUSDC2: { ...NONE, borrowed: 175 } },
    wallet: wallet({ tUSDC2: 1175 }),
    prices: { tWMON2: 0.42 },
  },
}

// ---------------------------------------------------------------------------------------------------------------
// History helpers
// ---------------------------------------------------------------------------------------------------------------
/** Rows to keep for each chart range: 4 hour step, so 6 intervals a day and 7 points for 24 hours (as the boards). */
export const RATE_ROWS_FOR_RANGE = { "1d": 7, "1w": 43, all: Number.POSITIVE_INFINITY } as const
