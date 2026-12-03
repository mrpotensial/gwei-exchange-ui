/**
 * Live settings adapter: a DEVICE store (localStorage). That counts as live (see contracts/settings.ts).
 *
 * Keys: `STORAGE_KEYS` in lib/constants.ts. Values keep the format of v1 where a key already exists:
 *   gwei-quickbuy-amount     "0.5"
 *   gwei_trading_mode        "lite" | "pro"
 *   gwei_order_type          "market" | "limit"
 *   gwei-selected-network    "monad-mainnet" | "monad-testnet"
 *   gwei-hide-balances       "true" | "false"
 *   gwei-trade-panel         "true" | "false"
 *   gwei-market-columns      JSON array of column keys
 *   gwei-recent-tokens       JSON array of addresses, newest first, max 6
 *   gwei-last-pair           JSON `{ base, quote, pairAddress? }`
 *   fusion:presets           JSON `PresetState` (the 3 presets and the active index). The fee rows are not stored: they are read from the gas estimate.
 *
 * Rules:
 * - Reads never throw because of storage. A blocked or corrupt value gives the default. Writes fall back to memory for the page life.
 * - A change in this tab calls the listeners at once. A change in another tab arrives through the `storage` event.
 * - Later sync to the account is an endpoint-needed note: backend `GET/POST /api/user/settings/presets` take `userAddress` with no auth
 *   (APP-MAP-09-10 blocker 4). Do not call them until they check the Turnkey session JWT.
 * - Nothing touches `window` at creation. Everything runs inside a method call.
 */
import { DEFAULT_MARKET_COLUMNS, devicePrefsSchema, type AdapterContext, type DevicePrefs, type PresetIndex, type PresetState, type SettingsService, type TradingPreset } from "../contracts"
import { STORAGE_KEYS, networkFromStorageKey } from "../../lib/constants"
import { fusionEnv } from "../../lib/env"
import {
  DEFAULT_PREFS,
  applyActivePreset,
  applyPresetPatch,
  defaultPresets,
  normalisePrefsPatch,
  parsePresets,
  tradeDefaultsOf,
} from "../settings-core"
import { assertNoPlanRunning } from "../../state/plans"
import { pairRefSchema, type Network } from "../types"
import { readGasEstimate } from "./_gas"

// ---------------------------------------------------------------------------------------------------------------
// Storage with a memory fallback
// ---------------------------------------------------------------------------------------------------------------
const memory = new Map<string, string>()

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

function readKey(key: string): string | null {
  const s = storage()
  if (s) {
    try {
      const v = s.getItem(key)
      if (v !== null) return v
    } catch {
      /* fall through to memory */
    }
  }
  return memory.get(key) ?? null
}

function writeKey(key: string, value: string): void {
  memory.set(key, value)
  const s = storage()
  if (!s) return
  try {
    s.setItem(key, value)
  } catch {
    /* storage is full or blocked: the memory copy keeps the value for this page life */
  }
}

function readJson(key: string): unknown {
  const raw = readKey(key)
  if (raw === null) return undefined
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}

const WATCHED_KEYS = new Set<string>([
  STORAGE_KEYS.presets,
  STORAGE_KEYS.quickBuyAmount,
  STORAGE_KEYS.hideBalances,
  STORAGE_KEYS.bookPanelOpen,
  STORAGE_KEYS.marketColumns,
  STORAGE_KEYS.tradingMode,
  STORAGE_KEYS.orderType,
  STORAGE_KEYS.recentTokens,
  STORAGE_KEYS.recentPairs,
  STORAGE_KEYS.lastPair,
  STORAGE_KEYS.network,
])

// ---------------------------------------------------------------------------------------------------------------
// Prefs
// ---------------------------------------------------------------------------------------------------------------
function parseBool(raw: string | null, fallback: boolean): boolean {
  if (raw === null) return fallback
  const v = raw.trim().toLowerCase()
  if (v === "true" || v === "1") return true
  if (v === "false" || v === "0") return false
  return fallback
}

/**
 * The prefs as they are on this device now. Pure and synchronous. Exported for the shell, which needs `hideBalances` before the first paint
 * is settled. UI code should use the hooks.
 */
export function readDevicePrefs(): DevicePrefs {
  const quick = readKey(STORAGE_KEYS.quickBuyAmount)
  const mode = readKey(STORAGE_KEYS.tradingMode)
  const order = readKey(STORAGE_KEYS.orderType)
  const columns = readJson(STORAGE_KEYS.marketColumns)
  const recent = readJson(STORAGE_KEYS.recentTokens)
  const recentPairs = readJson(STORAGE_KEYS.recentPairs)
  const pair = pairRefSchema.safeParse(readJson(STORAGE_KEYS.lastPair))

  const candidate = {
    quickBuyAmount: quick !== null && /^\d+(\.\d+)?$/.test(quick.trim()) && Number(quick) > 0 ? quick.trim() : DEFAULT_PREFS.quickBuyAmount,
    hideBalances: parseBool(readKey(STORAGE_KEYS.hideBalances), DEFAULT_PREFS.hideBalances),
    bookPanelOpen: parseBool(readKey(STORAGE_KEYS.bookPanelOpen), DEFAULT_PREFS.bookPanelOpen),
    marketColumns: Array.isArray(columns) && columns.every((c) => typeof c === "string") && columns.length > 0 ? (columns as string[]) : [...DEFAULT_MARKET_COLUMNS],
    tradeView: mode === "lite" || mode === "pro" ? mode : DEFAULT_PREFS.tradeView,
    orderType: order === "market" || order === "limit" ? order : DEFAULT_PREFS.orderType,
    recentTokens: Array.isArray(recent) ? recent : [],
    recentPairs: Array.isArray(recentPairs) ? recentPairs : [],
    lastPair: pair.success ? pair.data : null,
  }
  const parsed = devicePrefsSchema.safeParse(candidate)
  if (parsed.success) return parsed.data
  // One bad field (for example a recent token that is not an address) must not drop the other fields.
  const fallbackRecent = devicePrefsSchema.shape.recentTokens.safeParse(candidate.recentTokens)
  const fallbackPairs = devicePrefsSchema.shape.recentPairs.safeParse(candidate.recentPairs)
  return { ...candidate, recentTokens: fallbackRecent.success ? fallbackRecent.data : [], recentPairs: fallbackPairs.success ? fallbackPairs.data : [] } as DevicePrefs
}

function writePrefs(patch: Partial<DevicePrefs>): void {
  if (patch.quickBuyAmount !== undefined) writeKey(STORAGE_KEYS.quickBuyAmount, patch.quickBuyAmount)
  if (patch.hideBalances !== undefined) writeKey(STORAGE_KEYS.hideBalances, String(patch.hideBalances))
  if (patch.bookPanelOpen !== undefined) writeKey(STORAGE_KEYS.bookPanelOpen, String(patch.bookPanelOpen))
  if (patch.marketColumns !== undefined) writeKey(STORAGE_KEYS.marketColumns, JSON.stringify(patch.marketColumns))
  if (patch.tradeView !== undefined) writeKey(STORAGE_KEYS.tradingMode, patch.tradeView)
  if (patch.orderType !== undefined) writeKey(STORAGE_KEYS.orderType, patch.orderType)
  if (patch.recentTokens !== undefined) writeKey(STORAGE_KEYS.recentTokens, JSON.stringify(patch.recentTokens))
  if (patch.recentPairs !== undefined) writeKey(STORAGE_KEYS.recentPairs, JSON.stringify(patch.recentPairs))
  if (patch.lastPair !== undefined) writeKey(STORAGE_KEYS.lastPair, JSON.stringify(patch.lastPair))
}

// ---------------------------------------------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------------------------------------------
function readPresets(): PresetState {
  const raw = readJson(STORAGE_KEYS.presets)
  return raw === undefined ? defaultPresets() : parsePresets(raw)
}

function writePresets(state: PresetState): void {
  // The fee rows are derived. Never store them.
  const stored: PresetState = {
    presets: state.presets.map((p): TradingPreset => ({ ...p, recommendedFee: null, maxFee: null })) as PresetState["presets"],
    activeIndex: state.activeIndex,
  }
  writeKey(STORAGE_KEYS.presets, JSON.stringify(stored))
}

// ---------------------------------------------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------------------------------------------
function readNetwork(): Network {
  return networkFromStorageKey(readKey(STORAGE_KEYS.network)) ?? fusionEnv.NETWORK
}

// ---------------------------------------------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------------------------------------------
export function createLiveSettingsService(ctx: AdapterContext): SettingsService {
  const listeners = new Set<() => void>()
  let storageAttached = false

  const emit = () => listeners.forEach((l) => l())

  function attachStorageEvent(): void {
    if (storageAttached || typeof window === "undefined") return
    storageAttached = true
    window.addEventListener("storage", (event) => {
      // `key === null` means the whole store was cleared.
      if (event.key === null || WATCHED_KEYS.has(event.key)) emit()
    })
  }

  /** Presets with the fee rows read from the gas estimate. `null` fees stay `null` when the RPC does not answer. */
  async function withFees(state: PresetState): Promise<PresetState> {
    const estimate = await readGasEstimate(ctx)
    if (!estimate) return state
    const recommendedFee = estimate.recommendedFee?.amount ?? null
    const maxFee = estimate.maxFee?.amount ?? null
    return { ...state, presets: state.presets.map((p) => ({ ...p, recommendedFee, maxFee })) as PresetState["presets"] }
  }

  return {
    getPresets: () => withFees(readPresets()),

    async updatePreset(index: PresetIndex, patch: Partial<TradingPreset>) {
      // The fee rows are not editable fields. Drop them from the patch.
      const { recommendedFee: _r, maxFee: _m, ...editable } = patch
      void _r
      void _m
      const next = applyPresetPatch(readPresets(), index, editable)
      writePresets(next)
      emit()
      return withFees(next)
    },

    async setActivePreset(index: PresetIndex) {
      const next = applyActivePreset(readPresets(), index)
      writePresets(next)
      emit()
      return withFees(next)
    },

    async getTradeDefaults() {
      return tradeDefaultsOf(readPresets())
    },

    async getPrefs() {
      return readDevicePrefs()
    },

    async setPrefs(patch: Partial<DevicePrefs>) {
      const clean = normalisePrefsPatch(patch)
      writePrefs(clean)
      emit()
      return readDevicePrefs()
    },

    subscribe(listener) {
      attachStorageEvent()
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    async getNetwork() {
      return readNetwork()
    },

    setNetwork(network: Network): Promise<void> {
      // The switch reloads the page. A plan that is building or running would stop half way.
      try {
        assertNoPlanRunning("switch network")
      } catch (error) {
        return Promise.reject(error)
      }
      writeKey(STORAGE_KEYS.network, network === "mainnet" ? "monad-mainnet" : "monad-testnet")
      emit()
      // "Switching reloads the page." The promise never resolves in the old page.
      if (typeof window !== "undefined") window.location.reload()
      return new Promise<void>(() => undefined)
    },
  }
}
