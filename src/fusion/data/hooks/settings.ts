/**
 * Settings hooks. Contract: ../contracts/settings.ts. Device store: reads and writes are instant. Presets save at once (no Save button).
 *
 *   usePresets(), useUpdatePreset(), useSetActivePreset()   the 3 presets (Balanced, Fast, Careful) and the active one
 *   useTradeDefaults()          slippage and max price impact that seed a new order (the active preset and 5%)
 *   usePrefs(), useSetPrefs()   all device prefs: quick buy amount, hide balances, book panel, columns, Lite or Pro, order type, recents
 *   useHideBalances()           `{ hidden, ready, set, toggle }`. `hidden` is true until the device value is known, so a hidden balance never flashes.
 *   useQuickBuyAmount()         `{ amount, set }` in MON
 *   useTradeView()              `{ view, set }` Lite or Pro
 *   useNetworkSetting(), useSetNetwork()   the network chip. Switching reloads the page.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect } from "react"

import { QUICK_BUY_DEFAULT_AMOUNT } from "../../lib/constants"
import type { DevicePrefs, PresetIndex, TradeView, TradingPreset } from "../contracts"
import { keys } from "../keys"
import { useService } from "../ServicesProvider"
import type { Decimal, Network } from "../types"

function useSettingsSync() {
  const svc = useService("settings")
  const queryClient = useQueryClient()
  useEffect(() => svc.subscribe(() => void queryClient.invalidateQueries({ queryKey: keys.settings.all })), [svc, queryClient])
}

/** The fee rows come from the gas estimate, so the presets refresh once a minute. Device edits update the cache at once. */
export function usePresets() {
  const svc = useService("settings")
  useSettingsSync()
  return useQuery({ queryKey: keys.settings.presets, queryFn: () => svc.getPresets(), staleTime: 60_000 })
}

export function useUpdatePreset() {
  const svc = useService("settings")
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (v: { index: PresetIndex; patch: Partial<TradingPreset> }) => svc.updatePreset(v.index, v.patch),
    onSuccess: (state) => {
      queryClient.setQueryData(keys.settings.presets, state)
      void queryClient.invalidateQueries({ queryKey: keys.settings.tradeDefaults })
    },
  })
}

export function useSetActivePreset() {
  const svc = useService("settings")
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (index: PresetIndex) => svc.setActivePreset(index),
    onSuccess: (state) => {
      queryClient.setQueryData(keys.settings.presets, state)
      void queryClient.invalidateQueries({ queryKey: keys.settings.tradeDefaults })
    },
  })
}

/** Slippage and max price impact that seed a new order (the active preset and 5%). The ticket popover edits its own copy. */
export function useTradeDefaults() {
  const svc = useService("settings")
  useSettingsSync()
  return useQuery({ queryKey: keys.settings.tradeDefaults, queryFn: () => svc.getTradeDefaults(), staleTime: Infinity })
}

export function usePrefs() {
  const svc = useService("settings")
  useSettingsSync()
  return useQuery({ queryKey: keys.settings.prefs, queryFn: () => svc.getPrefs(), staleTime: Infinity })
}

/** `setPrefs({ hideBalances: true })`. Updates the cache at once and rolls back when the write fails. */
export function useSetPrefs() {
  const svc = useService("settings")
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (patch: Partial<DevicePrefs>) => svc.setPrefs(patch),
    onMutate: (patch) => {
      const previous = queryClient.getQueryData<DevicePrefs>(keys.settings.prefs)
      queryClient.setQueryData<DevicePrefs>(keys.settings.prefs, (current) => (current ? { ...current, ...patch } : current))
      return { previous }
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(keys.settings.prefs, context.previous)
    },
    onSuccess: (prefs) => queryClient.setQueryData(keys.settings.prefs, prefs),
  })
}

export interface HideBalances {
  /** True replaces every amount with dots, also in the top bar pill. True while the device value is not known yet. */
  hidden: boolean
  /** False until the device value is known. */
  ready: boolean
  set: (hidden: boolean) => void
  toggle: () => void
}

/** The eye button. Dots until the value is known, so a balance that the user hid never shows for one frame. */
export function useHideBalances(): HideBalances {
  const prefs = usePrefs().data
  const { mutate } = useSetPrefs()
  const hidden = prefs ? prefs.hideBalances : true
  const set = useCallback((value: boolean) => mutate({ hideBalances: value }), [mutate])
  const toggle = useCallback(() => mutate({ hideBalances: !hidden }), [mutate, hidden])
  return { hidden, ready: !!prefs, set, toggle }
}

/** The quick buy amount in MON ("0.5"). Falls back to the default while loading. */
export function useQuickBuyAmount(): { amount: Decimal; ready: boolean; set: (amount: Decimal) => void } {
  const prefs = usePrefs().data
  const { mutate } = useSetPrefs()
  const set = useCallback((amount: Decimal) => mutate({ quickBuyAmount: amount }), [mutate])
  return { amount: prefs?.quickBuyAmount ?? QUICK_BUY_DEFAULT_AMOUNT, ready: !!prefs, set }
}

/** Lite or Pro. "pro" while loading. */
export function useTradeView(): { view: TradeView; ready: boolean; set: (view: TradeView) => void } {
  const prefs = usePrefs().data
  const { mutate } = useSetPrefs()
  const set = useCallback((view: TradeView) => mutate({ tradeView: view }), [mutate])
  return { view: prefs?.tradeView ?? "pro", ready: !!prefs, set }
}

export function useNetworkSetting() {
  const svc = useService("settings")
  return useQuery({ queryKey: keys.settings.network, queryFn: () => svc.getNetwork(), staleTime: Infinity })
}

/** Writes the choice and reloads the page ("Switching reloads the page."). */
export function useSetNetwork() {
  const svc = useService("settings")
  return useMutation({ mutationFn: (network: Network) => svc.setNetwork(network) })
}
