/**
 * System hooks. Contract: ../contracts/system.ts. No backend: every hook reads the browser or the WebSocket manager.
 *
 *   useConnection()      "live" | "reconnecting" | "offline" with the attempt. Updates on events. `data` is undefined for one tick at load.
 *   useIsLive()          false only when the connection is known to be reconnecting or offline: prices go grey
 *   useReconnect()       the "Reconnect" button
 *   useGasEstimate()     gas price and the fee rows. `data === null` shows the dash
 *   usePwa()             install and update state, and the four actions
 *   useHealth()          backend health and the app version
 *   useAppStatus()       one object for the status bar: connection, network, version, update and install flags
 *   useExplorer(), useCopy()
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect } from "react"

import { keys } from "../keys"
import { useNetwork, useService } from "../ServicesProvider"

/** Connection state for the status bar and the mobile pill. Updates on events. */
export function useConnection() {
  const svc = useService("system")
  const queryClient = useQueryClient()
  useEffect(() => svc.subscribeConnection((state) => queryClient.setQueryData(keys.system.connection, state)), [svc, queryClient])
  return useQuery({ queryKey: keys.system.connection, queryFn: () => svc.getConnection(), staleTime: Infinity })
}

/**
 * `true` unless the connection is known to be `reconnecting` or `offline` (DESIGN rule: "Prices turn grey, not red, when the connection
 * is not live"). It stays `true` for the one tick before the first answer, so the page does not flash grey at load. A page can use it to
 * choose grey for a price. Most pages do not need it: the shell sets `data-connection` on `<html>` and the class `fu-live-grey` follows.
 */
export function useIsLive(): boolean {
  const status = useConnection().data?.status
  return status !== "reconnecting" && status !== "offline"
}

/** "Reconnect". */
export function useReconnect() {
  const svc = useService("system")
  return useMutation({ mutationFn: () => svc.reconnect() })
}

/** `data` is `null` when the RPC does not answer: the fee rows show the dash. */
export function useGasEstimate() {
  const svc = useService("system")
  return useQuery({ queryKey: keys.system.gas, queryFn: () => svc.getGasEstimate(), staleTime: 15_000 })
}

/** Install and update state for the install dialog and the update card. */
export function usePwa() {
  const svc = useService("system")
  const queryClient = useQueryClient()
  useEffect(() => svc.subscribePwa((state) => queryClient.setQueryData(keys.system.pwa, state)), [svc, queryClient])
  const query = useQuery({ queryKey: keys.system.pwa, queryFn: () => svc.getPwaState(), staleTime: Infinity })
  return {
    ...query,
    promptInstall: () => svc.promptInstall(),
    dismissInstall: (kind: "later" | "declined" | "close") => svc.dismissInstall(kind),
    applyUpdate: () => svc.applyUpdate(),
    dismissUpdate: () => svc.dismissUpdate(),
  }
}

export function useHealth() {
  const svc = useService("system")
  return useQuery({ queryKey: keys.system.health, queryFn: () => svc.getHealth(), staleTime: 60_000 })
}

/** Explorer links for the current network. Synchronous. */
export function useExplorer() {
  const svc = useService("system")
  return {
    txUrl: useCallback((hash: string) => svc.explorerTxUrl(hash), [svc]),
    addressUrl: useCallback((address: string) => svc.explorerAddressUrl(address), [svc]),
  }
}

/** Copy text. Returns when done. The caller shows "Copied" for 2 s. */
export function useCopy() {
  const svc = useService("system")
  return useCallback((text: string) => svc.copy(text), [svc])
}

export interface AppStatus {
  /** `undefined` for one tick at load. Treat it as not live: prices stay grey until the first answer. */
  connection: import("../contracts").ConnectionState | undefined
  network: "mainnet" | "testnet"
  /** From `GET /api/health`. `null` until it answers or when it fails. */
  version: string | null
  updateAvailable: boolean
  /** The install dialog can show now. */
  canInstall: boolean
  /** The iPhone "Add to Home Screen" steps sheet can show now. */
  canGuide: boolean
  /** "chromium", "ios" or "other". `undefined` until the first answer. */
  platform: import("../contracts").PwaState["platform"] | undefined
  installed: boolean
}

/** The status bar and the mobile pill in one call. */
export function useAppStatus(): AppStatus {
  const connection = useConnection().data
  const network = useNetwork()
  const version = useHealth().data?.version ?? null
  const pwa = usePwa().data
  return {
    connection,
    network,
    version,
    updateAvailable: pwa?.updateAvailable ?? false,
    canInstall: pwa?.canPrompt ?? false,
    canGuide: pwa?.canGuide ?? false,
    platform: pwa?.platform,
    installed: pwa?.installed ?? false,
  }
}
