/**
 * `settings` service: device settings, trading presets and the network choice.
 * Default mode: `live` with a DEVICE store (localStorage). That counts as live.
 *
 * Move to the account later: backend `GET/POST /api/user/settings/presets?userAddress`, `PUT/DELETE /api/user/settings/presets/{id}`
 * exist but take `userAddress` with no auth (APP-MAP-09-10, blocker 4). Do not call them until they check the Turnkey session JWT.
 *
 * Slippage in the ticket popover applies to that order only. The active preset seeds it (`getTradeDefaults`).
 */
import { z } from "zod"

import type { Network, Unsubscribe } from "../types"
import { addressSchema, decimalSchema, networkSchema, pairRefSchema } from "../types"
import type { ServiceFactory } from "./context"

export const presetIndexSchema = z.union([z.literal(0), z.literal(1), z.literal(2)])
export type PresetIndex = z.infer<typeof presetIndexSchema>

export const tradingPresetSchema = z.object({
  /** Editable name. The tab always reads "Preset 1", "Preset 2", "Preset 3". The status bar chip shows the name. */
  name: z.string(),
  slippageBps: z.number().int().min(0).max(5000),
  /** MON. */
  bribe: decimalSchema,
  /** 1 to 10. */
  priority: z.number().int().min(1).max(10),
  /** On: the fee rows are read-only. Off: the fields are editable. */
  autoFee: z.boolean(),
  /** MON. `null` shows the dash in the read-only fee row. The editor hides the fee rows while `FEE_FIELDS_WIRED` is false. Needs `system.getGasEstimate()`. */
  recommendedFee: decimalSchema.nullable(),
  maxFee: decimalSchema.nullable(),
})
export type TradingPreset = z.infer<typeof tradingPresetSchema>

export const presetStateSchema = z.object({
  presets: z.tuple([tradingPresetSchema, tradingPresetSchema, tradingPresetSchema]),
  activeIndex: presetIndexSchema,
})
export type PresetState = z.infer<typeof presetStateSchema>

/** Board defaults: Balanced 0.5 / 0.001 / 5 / auto on, Fast 1 / 0.01 / 8 / auto on, Careful 0.1 / 0 / 3 / auto off. */
export const DEFAULT_PRESETS: PresetState = {
  presets: [
    { name: "Balanced", slippageBps: 50, bribe: "0.001", priority: 5, autoFee: true, recommendedFee: null, maxFee: null },
    { name: "Fast", slippageBps: 100, bribe: "0.01", priority: 8, autoFee: true, recommendedFee: null, maxFee: null },
    { name: "Careful", slippageBps: 10, bribe: "0", priority: 3, autoFee: false, recommendedFee: null, maxFee: null },
  ],
  activeIndex: 0,
}

export const tradeViewSchema = z.enum(["lite", "pro"])
export type TradeView = z.infer<typeof tradeViewSchema>

export const orderTypeSchema = z.enum(["market", "limit"])
export type OrderType = z.infer<typeof orderTypeSchema>

export const devicePrefsSchema = z.object({
  /** MON. Quick buy amount on Markets. Default "0.5". */
  quickBuyAmount: decimalSchema,
  /** Replaces every amount with dots, also in the top bar pill. */
  hideBalances: z.boolean(),
  /** The order book panel on desktop Trade. */
  bookPanelOpen: z.boolean(),
  /** Visible Markets columns, by key: price, chg, vol, vchg, liq, mcap, swaps, makers, age, sec, spark. */
  marketColumns: z.array(z.string()),
  /** Default "pro". The default for new users and for mobile is an open question. */
  tradeView: tradeViewSchema,
  orderType: orderTypeSchema,
  /** Token select "Recent" chips, newest first, max 6. */
  recentTokens: z.array(addressSchema),
  /** Pair select "Recent" chips (Spot), newest first, max 6. */
  recentPairs: z.array(pairRefSchema),
  /** The pair `/trade` opens. `null` opens WMON / USDC. */
  lastPair: pairRefSchema.nullable(),
})
export type DevicePrefs = z.infer<typeof devicePrefsSchema>

export const DEFAULT_MARKET_COLUMNS = ["price", "chg", "vol", "liq", "mcap", "spark"] as const

export interface TradeDefaults {
  slippageBps: number
  /** 500 (5%) unless the user changes it for an order. */
  maxPriceImpactBps: number
}

export interface SettingsService {
  /**
   * The 3 trading presets and the active one. Live source: device store `STORAGE_KEYS.presets`.
   * Edits save at once (no Save button). Replaces `settings.presets()` and `settings.activePreset()`.
   */
  getPresets(): Promise<PresetState>

  /** Update one preset. Validates ranges. Errors: `invalid_input`. */
  updatePreset(index: PresetIndex, patch: Partial<TradingPreset>): Promise<PresetState>

  setActivePreset(index: PresetIndex): Promise<PresetState>

  /** The slippage and max price impact that seed a new order: the active preset slippage and `DEFAULT_MAX_PRICE_IMPACT_BPS`. */
  getTradeDefaults(): Promise<TradeDefaults>

  /** Device preferences. Live source: localStorage keys in `STORAGE_KEYS`. */
  getPrefs(): Promise<DevicePrefs>
  setPrefs(patch: Partial<DevicePrefs>): Promise<DevicePrefs>

  /** Fires when presets or prefs change (this tab or another tab). */
  subscribe(listener: () => void): Unsubscribe

  /** The network the device chose. Live source: localStorage `STORAGE_KEYS.network`, else `NEXT_PUBLIC_NETWORK`, else "mainnet". */
  getNetwork(): Promise<Network>

  /**
   * Switch network. Writes the device store and reloads the page ("Switching reloads the page.").
   * Live mode: the promise never resolves in the old page. Mock mode: updates the store and reloads too.
   */
  setNetwork(network: Network): Promise<void>
}

export type SettingsServiceFactory = ServiceFactory<SettingsService>
