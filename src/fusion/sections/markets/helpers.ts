/**
 * Pure helpers for the Markets section: links, labels and the quick buy rules. No React, no data calls.
 */
import type { MarketFilters, MarketSort, MarketToken } from "@/fusion/data"
import { cmpDec, isPositiveDec, mulDec } from "@/fusion/data/decimal-math"
import { WMON_ADDRESS } from "@/fusion/lib/constants"
import { formatAmount, formatUsd, MISSING } from "@/fusion/lib/format"
import { tradePath } from "@/fusion/shell/routes"

/** The page size of the Markets list (rows for each "Load more"). */
export { MARKETS_PAGE_SIZE } from "@/fusion/lib/constants"

const sameAddress = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.toLowerCase() === b.toLowerCase()

/**
 * The link of a row: the Trade page of the token. A token that is the quote side of its main pair (USDC, whose main pair is WMON / USDC)
 * opens with that pair partner as the pay token, so Trade never shows WMON data under a USDC title.
 */
export function tradeHref(token: Pick<MarketToken, "address" | "primaryPair">): string {
  const pair = token.primaryPair
  const quote = pair && !sameAddress(pair.base, token.address) ? pair.base : null
  return tradePath(token.address, { quote })
}

/** MON and WMON have no quick buy: the pay token of a quick buy is MON. */
export function canQuickBuy(token: Pick<MarketToken, "address" | "isNative">): boolean {
  return !token.isNative && !sameAddress(token.address, WMON_ADDRESS)
}

/** The text of a quick buy amount in the chip and the rows: "0.5", "5,000". */
export function amountLabel(amount: string): string {
  return formatAmount(amount, { maxDecimals: 6 })
}

/** Normalise a typed amount for storage and maths: "5." gives "5", ".5" gives "0.5". */
export function normaliseAmount(text: string): string {
  const t = text.startsWith(".") ? `0${text}` : text
  return t.endsWith(".") ? t.slice(0, -1) : t
}

/** A typed amount is valid when it is a number above 0. */
export function isValidAmount(text: string): boolean {
  if (!/^\d*\.?\d*$/.test(text)) return false
  const n = normaliseAmount(text)
  return n !== "" && isPositiveDec(n)
}

/** The most integer digits that the amount field takes. */
export const MAX_INT_DIGITS = 9

/** Clean typing in the amount field: digits and one dot. */
export function cleanAmountText(raw: string): string {
  const v = raw.replace(/,/g, "").replace(/[^0-9.]/g, "")
  const dot = v.indexOf(".")
  const cleaned = dot < 0 ? v : v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, "")
  // At most 9 integer digits and 6 decimals, as the chip shows.
  const i = cleaned.indexOf(".")
  if (i < 0) return cleaned.slice(0, MAX_INT_DIGITS)
  return cleaned.slice(0, Math.min(i, MAX_INT_DIGITS)) + cleaned.slice(i, i + 7)
}

/** True when `amount` is more than `balance`. Both are decimal strings. */
export function exceedsBalance(amount: string, balance: string | null | undefined): boolean {
  if (!balance || !isValidAmount(amount)) return false
  return cmpDec(normaliseAmount(amount), balance) > 0
}

/** "≈ $0.0172 per buy": the USD value of the amount. `null` while MON has no price. */
export function perBuyUsd(amount: string, monUsd: string | null | undefined): string | null {
  if (!monUsd || !isValidAmount(amount)) return null
  const usd = mulDec(normaliseAmount(amount), monUsd)
  const n = Number(usd)
  return formatUsd(usd, { decimals: n >= 1 ? 2 : 4 })
}

/** The backend counts swaps up to a page cap of 1,000. A count at the cap is a lower bound, so it reads "1,000+". */
export const SWAPS_CAP = 1000

/** The text of a 24h swap count. `null` gives the missing mark. */
export function swapsText(n: number | null): string {
  if (n === null) return MISSING
  const text = formatAmount(n, { maxDecimals: 0 })
  return n === SWAPS_CAP ? `${text}+` : text
}

export const SORT_LABELS: Record<MarketSort, string> = {
  vol: "24h volume",
  price: "Price",
  chg: "24h change",
  mcap: "Market cap",
  liq: "Liquidity",
  name: "Name",
  swaps: "Swaps",
  age: "Age",
}

/** The sort chips of the dialog and the sheet, in board order. */
export const SORT_OPTIONS: ReadonlyArray<MarketSort> = ["vol", "price", "chg", "mcap", "liq", "name", "swaps"]

export const DIR_LABELS: Record<MarketSort, Record<"asc" | "desc", string>> = {
  vol: { desc: "High to low", asc: "Low to high" },
  price: { desc: "High to low", asc: "Low to high" },
  chg: { desc: "High to low", asc: "Low to high" },
  mcap: { desc: "High to low", asc: "Low to high" },
  liq: { desc: "High to low", asc: "Low to high" },
  name: { desc: "Z to A", asc: "A to Z" },
  swaps: { desc: "High to low", asc: "Low to high" },
  age: { desc: "Oldest first", asc: "Newest first" },
}

export interface FilterGroup {
  key: keyof MarketFilters | "security"
  label: string
  options: ReadonlyArray<{ value: string; label: string }>
  /** The group has no data (security): its chips are off and a note shows. */
  disabled?: boolean
  note?: string
}

export const FILTER_GROUPS: ReadonlyArray<FilterGroup> = [
  {
    key: "mcap",
    label: "Market cap",
    options: [
      { value: "all", label: "All" },
      { value: "lt100k", label: "Under $100K" },
      { value: "100k-1m", label: "$100K to $1M" },
      { value: "1m-10m", label: "$1M to $10M" },
      { value: "gt10m", label: "Over $10M" },
    ],
  },
  {
    key: "liq",
    label: "Liquidity",
    options: [
      { value: "all", label: "All" },
      { value: "vlow", label: "Very low" },
      { value: "low", label: "Low" },
      { value: "med", label: "Medium" },
      { value: "high", label: "High" },
    ],
  },
  {
    key: "chg",
    label: "Price change",
    options: [
      { value: "all", label: "All" },
      { value: "pos", label: "Positive" },
      { value: "neg", label: "Negative" },
      { value: "up5", label: "Above +5%" },
      { value: "dn5", label: "Below -5%" },
    ],
  },
  {
    key: "security",
    label: "Security",
    options: [
      { value: "all", label: "All" },
      { value: "low", label: "Low" },
      { value: "med", label: "Medium" },
      { value: "high", label: "High" },
    ],
    disabled: true,
    note: "No security scores yet",
  },
]

/** Table columns that the Columns group toggles. `token` is always shown and has no entry. */
export type ColumnKey = "price" | "chg" | "vol" | "vchg" | "liq" | "mcap" | "swaps" | "makers" | "age" | "sec" | "spark"

export interface ColumnDef {
  key: ColumnKey
  label: string
  /** The sort key of the header, when the column sorts. */
  sort?: MarketSort
}

/** In table order. The chips of the Columns group use the same order. */
export const COLUMNS: ReadonlyArray<ColumnDef> = [
  { key: "price", label: "Price", sort: "price" },
  { key: "chg", label: "24h", sort: "chg" },
  { key: "vol", label: "24h volume", sort: "vol" },
  { key: "vchg", label: "Volume change" },
  { key: "liq", label: "Liquidity", sort: "liq" },
  { key: "mcap", label: "Market cap", sort: "mcap" },
  { key: "swaps", label: "Swaps", sort: "swaps" },
  { key: "makers", label: "Makers" },
  { key: "age", label: "Age" },
  { key: "sec", label: "Security" },
  { key: "spark", label: "7d" },
]

const COLUMN_KEYS = new Set<string>(COLUMNS.map((c) => c.key))

/** The visible column keys from the device value. An unknown key is dropped. */
export function visibleColumns(stored: readonly string[]): Set<ColumnKey> {
  return new Set(stored.filter((k): k is ColumnKey => COLUMN_KEYS.has(k)))
}

/** The grey line under the symbol on mobile follows the sort: "Liq", "MC", "Swaps" or "Vol". */
export function mobileSubKind(sort: MarketSort): "liq" | "mcap" | "swaps" | "vol" {
  return sort === "liq" ? "liq" : sort === "mcap" ? "mcap" : sort === "swaps" ? "swaps" : "vol"
}
