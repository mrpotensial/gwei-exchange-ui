/**
 * Mock settings adapter. Contract: ../contracts/settings.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md, section "settings".
 *
 * Data scenarios (combine with `+`):
 *   default (G-Presets, G-Settings: Balanced active, fee rows null, quick buy 0.5, Pro view, mainnet), preset2, fees, lite, testnet,
 *   bookhidden (the order book panel is closed), hidden (balances are hidden; the device key gwei-hide-balances = "true" does the same),
 *   norecent (no recent tokens in the token select), loading, error.
 * The default prefs hold five recent tokens (USDC, MON, USDT0, CHOG, EURW), so the Recent chips of the token select show.
 *
 * The mock keeps the state in memory for the page life. Edits do not touch localStorage, except the network: switching the network
 * writes the device key and reloads the page, like live mode, because every other service reads the network from the device.
 * Writes answer after 40 ms and ignore `loading` and `error` (a device write cannot fail that way).
 */
import { STORAGE_KEYS, networkFromStorageKey } from "../../lib/constants"
import type { AdapterContext, DevicePrefs, PresetIndex, PresetState, SettingsService, TradingPreset } from "../contracts"
import { mockTokenBySymbol } from "../fixtures/market"
import { SETTINGS_FEES } from "../fixtures/settings"
import { DEFAULT_PREFS, applyActivePreset, applyPresetPatch, defaultPresets, normalisePrefsPatch, tradeDefaultsOf } from "../settings-core"
import { type Network } from "../types"
import { createMockStore, hasScenario, mockLatency, sleep } from "./_infra"

interface SettingsMockState {
  presets: PresetState
  prefs: DevicePrefs
}

function seed(): SettingsMockState {
  const presets = defaultPresets()
  if (hasScenario("settings", "preset2")) presets.activeIndex = 1
  if (hasScenario("settings", "fees")) {
    presets.presets = presets.presets.map((p) => ({ ...p, ...SETTINGS_FEES })) as PresetState["presets"]
  }
  const prefs: DevicePrefs = { ...DEFAULT_PREFS, marketColumns: [...DEFAULT_PREFS.marketColumns] }
  if (hasScenario("settings", "lite")) prefs.tradeView = "lite"
  if (hasScenario("settings", "bookhidden")) prefs.bookPanelOpen = false
  if (hasScenario("settings", "hidden") || storedHideBalances()) prefs.hideBalances = true
  if (!hasScenario("settings", "norecent")) {
    prefs.recentTokens = ["USDC", "MON", "USDT0", "CHOG", "EURW"].flatMap((symbol) => {
      const token = mockTokenBySymbol(symbol)
      return token ? [token.address] : []
    })
    const usdc = mockTokenBySymbol("USDC")
    prefs.recentPairs = usdc
      ? ["WMON", "USDT0", "CHOG", "EURW"].flatMap((symbol) => {
          const token = mockTokenBySymbol(symbol)
          return token ? [{ base: token.address, quote: usdc.address, pairAddress: null }] : []
        })
      : []
  }
  return { presets, prefs }
}

function getStore() {
  return createMockStore<SettingsMockState>("settings-mock", seed)
}

function storedHideBalances(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(STORAGE_KEYS.hideBalances) === "true"
  } catch {
    return false
  }
}

function storedNetwork(): Network | null {
  try {
    return typeof window === "undefined" ? null : networkFromStorageKey(window.localStorage.getItem(STORAGE_KEYS.network))
  } catch {
    return null
  }
}

export function createMockSettingsService(_ctx: AdapterContext): SettingsService {
  return {
    getPresets: () => mockLatency("settings", () => getStore().get().presets, { ms: 40 }),

    async updatePreset(index: PresetIndex, patch: Partial<TradingPreset>) {
      await sleep(40)
      const store = getStore()
      // Fee rows are display data. The mock keeps what the scenario seeded.
      const { recommendedFee: _r, maxFee: _m, ...editable } = patch
      void _r
      void _m
      const next = applyPresetPatch(store.get().presets, index, editable)
      const keepFees = store.get().presets.presets
      const merged: PresetState = {
        activeIndex: next.activeIndex,
        presets: next.presets.map((p, i) => ({ ...p, recommendedFee: keepFees[i].recommendedFee, maxFee: keepFees[i].maxFee })) as PresetState["presets"],
      }
      store.update((s) => ({ ...s, presets: merged }))
      return merged
    },

    async setActivePreset(index: PresetIndex) {
      await sleep(40)
      const store = getStore()
      const next = applyActivePreset(store.get().presets, index)
      store.update((s) => ({ ...s, presets: next }))
      return next
    },

    getTradeDefaults: () => mockLatency("settings", () => tradeDefaultsOf(getStore().get().presets), { ms: 40 }),

    getPrefs: () => mockLatency("settings", () => getStore().get().prefs, { ms: 40 }),

    async setPrefs(patch: Partial<DevicePrefs>) {
      await sleep(40)
      const store = getStore()
      const clean = normalisePrefsPatch(patch)
      return store.update((s) => ({ ...s, prefs: { ...s.prefs, ...clean } })).prefs
    },

    subscribe: (listener) => getStore().subscribe(listener),

    getNetwork: () => mockLatency("settings", () => storedNetwork() ?? (hasScenario("settings", "testnet") ? "testnet" : "mainnet"), { ms: 40 }),

    setNetwork(network: Network): Promise<void> {
      try {
        if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEYS.network, network === "mainnet" ? "monad-mainnet" : "monad-testnet")
      } catch {
        /* blocked storage: the reload shows the old network */
      }
      if (typeof window !== "undefined") window.location.reload()
      return new Promise<void>(() => undefined)
    },
  }
}
