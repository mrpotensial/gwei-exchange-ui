/**
 * Pure rules of the `settings` service, shared by the live adapter (device store) and the mock adapter (memory store).
 * No storage, no React. Validation throws `ServiceError("invalid_input")`.
 */
import {
  DEFAULT_MARKET_COLUMNS,
  DEFAULT_PRESETS,
  devicePrefsSchema,
  presetIndexSchema,
  presetStateSchema,
  tradingPresetSchema,
  type DevicePrefs,
  type PresetIndex,
  type PresetState,
  type TradingPreset,
} from "./contracts"
import { DEFAULT_MAX_PRICE_IMPACT_BPS, QUICK_BUY_DEFAULT_AMOUNT } from "../lib/constants"
import { ServiceError } from "./types"

export const PRESET_NAME_MAX = 24
export const RECENT_TOKENS_MAX = 6
export const RECENT_PAIRS_MAX = 6
const DECIMAL = /^\d+(\.\d+)?$/

export const DEFAULT_PREFS: DevicePrefs = {
  quickBuyAmount: QUICK_BUY_DEFAULT_AMOUNT,
  hideBalances: false,
  // The order book panel is open. Below 1280 px the Trade page starts it hidden by width (BookHidden), whatever this says.
  bookPanelOpen: true,
  marketColumns: [...DEFAULT_MARKET_COLUMNS],
  tradeView: "pro",
  orderType: "market",
  recentTokens: [],
  recentPairs: [],
  lastPair: null,
}

/** A fresh copy of the board presets (Balanced, Fast, Careful). */
export function defaultPresets(): PresetState {
  return {
    presets: [{ ...DEFAULT_PRESETS.presets[0] }, { ...DEFAULT_PRESETS.presets[1] }, { ...DEFAULT_PRESETS.presets[2] }],
    activeIndex: DEFAULT_PRESETS.activeIndex,
  }
}

/** Parse a stored preset state. Anything that does not fit the schema gives the defaults, so a bad value never breaks the app. */
export function parsePresets(raw: unknown): PresetState {
  const parsed = presetStateSchema.safeParse(raw)
  if (!parsed.success) return defaultPresets()
  return {
    presets: [clean(parsed.data.presets[0]), clean(parsed.data.presets[1]), clean(parsed.data.presets[2])],
    activeIndex: parsed.data.activeIndex,
  }
}

/** The fee rows are derived (never stored): they come from the gas estimate at read time. */
function clean(preset: TradingPreset): TradingPreset {
  return { ...preset, recommendedFee: null, maxFee: null }
}

function invalid(message: string): never {
  throw new ServiceError("invalid_input", message)
}

/** Apply a patch to one preset after checking ranges. Returns the new state. The fee rows stay `null` here. */
export function applyPresetPatch(state: PresetState, index: PresetIndex, patch: Partial<TradingPreset>): PresetState {
  if (!presetIndexSchema.safeParse(index).success) invalid("Preset index must be 0, 1 or 2.")
  const current = state.presets[index]
  const next: TradingPreset = { ...current, ...patch }
  if (typeof next.name !== "string" || next.name.trim().length < 1 || next.name.trim().length > PRESET_NAME_MAX) invalid(`A preset name has 1 to ${PRESET_NAME_MAX} characters.`)
  if (!Number.isInteger(next.slippageBps) || next.slippageBps < 0 || next.slippageBps > 5000) invalid("Slippage must be between 0% and 50%.")
  if (!DECIMAL.test(next.bribe)) invalid("The bribe must be an amount of MON.")
  if (!Number.isInteger(next.priority) || next.priority < 1 || next.priority > 10) invalid("Priority must be between 1 and 10.")
  const checked = tradingPresetSchema.safeParse({ ...next, name: next.name.trim(), recommendedFee: null, maxFee: null })
  if (!checked.success) invalid("The preset values are not valid.")
  const presets = [...state.presets] as PresetState["presets"]
  presets[index] = checked.data
  return { presets, activeIndex: state.activeIndex }
}

export function applyActivePreset(state: PresetState, index: PresetIndex): PresetState {
  if (!presetIndexSchema.safeParse(index).success) invalid("Preset index must be 0, 1 or 2.")
  return { presets: state.presets, activeIndex: index }
}

export function tradeDefaultsOf(state: PresetState) {
  return { slippageBps: state.presets[state.activeIndex].slippageBps, maxPriceImpactBps: DEFAULT_MAX_PRICE_IMPACT_BPS }
}

/** Validate and normalise a prefs patch. Throws on a bad field. Returns only the keys that were in the patch. */
export function normalisePrefsPatch(patch: Partial<DevicePrefs>): Partial<DevicePrefs> {
  const out: Partial<DevicePrefs> = {}
  const shape = devicePrefsSchema.partial().safeParse(patch)
  if (!shape.success) invalid(`A device setting is not valid: ${shape.error.issues[0]?.path.join(".") ?? "unknown"}.`)
  const p = shape.data
  if (p.quickBuyAmount !== undefined) {
    if (!DECIMAL.test(p.quickBuyAmount) || Number(p.quickBuyAmount) <= 0) invalid("The quick buy amount must be above zero.")
    out.quickBuyAmount = p.quickBuyAmount
  }
  if (p.hideBalances !== undefined) out.hideBalances = p.hideBalances
  if (p.bookPanelOpen !== undefined) out.bookPanelOpen = p.bookPanelOpen
  if (p.marketColumns !== undefined) out.marketColumns = [...new Set(p.marketColumns)]
  if (p.tradeView !== undefined) out.tradeView = p.tradeView
  if (p.orderType !== undefined) out.orderType = p.orderType
  if (p.recentTokens !== undefined) {
    const seen = new Set<string>()
    out.recentTokens = p.recentTokens.filter((a) => (seen.has(a.toLowerCase()) ? false : (seen.add(a.toLowerCase()), true))).slice(0, RECENT_TOKENS_MAX)
  }
  if (p.recentPairs !== undefined) {
    const seen = new Set<string>()
    out.recentPairs = p.recentPairs
      .filter((r) => {
        const id = `${r.base.toLowerCase()}|${r.quote.toLowerCase()}`
        return seen.has(id) ? false : (seen.add(id), true)
      })
      .slice(0, RECENT_PAIRS_MAX)
  }
  if (p.lastPair !== undefined) out.lastPair = p.lastPair
  return out
}
