/**
 * The order of the markets in the switcher: the boards list tUSDC2, tUSDT, tWMON2, tWETH, tWBTC, tDAI.
 * A market that is not in the list goes last, in the order the source gave.
 */
const ORDER = ["tUSDC2", "tUSDT", "tWMON2", "tWETH", "tWBTC", "tDAI"]

export function ORDER_OF<T extends { symbol: string }>(markets: readonly T[]): T[] {
  const rank = (m: T) => {
    const i = ORDER.indexOf(m.symbol)
    return i < 0 ? ORDER.length : i
  }
  return markets.map((m, i) => ({ m, i })).sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i).map((x) => x.m)
}
