/**
 * Manual fee values of the trading presets ("Recommended fee" and "Max fee" while "Auto fee" is off).
 *
 * The `settings` service does not store them: `updatePreset` drops `recommendedFee` and `maxFee` because the fee rows of a
 * preset are read from the gas estimate. The presets editor keeps the typed values here, on the device, until the settings
 * contract gets fields for them (see docs/frontend/21-global.md, "Open items"). Nothing else reads them yet. While
 * `FEE_FIELDS_WIRED` is false in sections/global/presets.tsx the editor hides the fee fields, so nothing writes them either.
 */
import { create } from "zustand"

import type { PresetIndex } from "../data/contracts"

const STORAGE_KEY = "fusion:preset-manual-fees"

export interface ManualFees {
  recommended: string
  max: string
}

type FeeMap = Record<PresetIndex, ManualFees>

const EMPTY: FeeMap = {
  0: { recommended: "", max: "" },
  1: { recommended: "", max: "" },
  2: { recommended: "", max: "" },
}

function read(): FeeMap {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as Partial<Record<string, Partial<ManualFees>>>
    const pick = (i: PresetIndex): ManualFees => ({
      recommended: typeof parsed[i]?.recommended === "string" ? (parsed[i]?.recommended as string) : "",
      max: typeof parsed[i]?.max === "string" ? (parsed[i]?.max as string) : "",
    })
    return { 0: pick(0), 1: pick(1), 2: pick(2) }
  } catch {
    return EMPTY
  }
}

function write(map: FeeMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    /* blocked storage: the values last for this page life only */
  }
}

interface PresetFeesState {
  fees: FeeMap
  /** False until the device value has been read (after hydration). */
  hydrated: boolean
  hydrate: () => void
  set: (index: PresetIndex, patch: Partial<ManualFees>) => void
}

export const usePresetFees = create<PresetFeesState>((set, get) => ({
  fees: EMPTY,
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) return
    set({ fees: read(), hydrated: true })
  },
  set: (index, patch) => {
    const next: FeeMap = { ...get().fees, [index]: { ...get().fees[index], ...patch } }
    set({ fees: next, hydrated: true })
    write(next)
  },
}))
