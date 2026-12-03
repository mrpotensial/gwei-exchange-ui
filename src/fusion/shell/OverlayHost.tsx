"use client"

/**
 * Mounts the overlays that many pages open. Each overlay is a lazy import from its section folder, so a page that never
 * opens the overlay never loads its code. An overlay mounts only while it is open.
 *
 * Add an overlay: add its name to `OverlayPropsMap` in `state/overlays.ts`, export the component from
 * `sections/<unit>/overlays.tsx` and add one line to `REGISTRY` below.
 */
import dynamic from "next/dynamic"
import { useEffect, type ComponentType } from "react"

import { fusionEnv } from "../lib/env"
import { OVERLAY_NAMES, overlays, useOverlays, type OverlayName, type OverlayPropsMap } from "../state/overlays"

type Props<K extends OverlayName> = OverlayPropsMap[K] extends undefined ? Record<string, never> : OverlayPropsMap[K]

function lazy<K extends OverlayName>(load: () => Promise<ComponentType<Props<K>>>): ComponentType<Props<K>> {
  return dynamic(load, { ssr: false, loading: () => null }) as ComponentType<Props<K>>
}

type Registry = { [K in OverlayName]?: ComponentType<Props<K>> }

const REGISTRY: Registry = {
  login: lazy<"login">(() => import("../sections/login/overlays").then((m) => m.LoginOverlay)),
  welcome: lazy<"welcome">(() => import("../sections/login/overlays").then((m) => m.WelcomeOverlay)),
  deposit: lazy<"deposit">(() => import("../sections/portfolio/overlays").then((m) => m.DepositOverlay)),
  withdraw: lazy<"withdraw">(() => import("../sections/portfolio/overlays").then((m) => m.WithdrawOverlay)),
  search: lazy<"search">(() => import("../sections/markets/overlays").then((m) => m.SearchOverlay)),
  tokenSelect: lazy<"tokenSelect">(() => import("../sections/trade/overlays").then((m) => m.TokenSelectOverlay)),
  pairSelect: lazy<"pairSelect">(() => import("../sections/trade/overlays").then((m) => m.PairSelectOverlay)),
  presets: lazy<"presets">(() => import("../sections/global/overlays").then((m) => m.PresetsOverlay)),
  slippage: lazy<"slippage">(() => import("../sections/global/overlays").then((m) => m.SlippageOverlay)),
  install: lazy<"install">(() => import("../sections/global/overlays").then((m) => m.InstallOverlay)),
  update: lazy<"update">(() => import("../sections/global/overlays").then((m) => m.UpdateOverlay)),
  // "account" and "network" are sheets that the shell mounts itself (AccountSheet, NetworkSheet).
}

/**
 * Development only: `?__overlay=search` opens an overlay when the page loads, so a screenshot can show it.
 * Add `&__props={"query":"wm"}` for props. A production build ignores both.
 */
function useDevOverlayQuery() {
  useEffect(() => {
    if (fusionEnv.IS_PRODUCTION) return
    const params = new URLSearchParams(window.location.search)
    const name = params.get("__overlay")
    if (!name || !(OVERLAY_NAMES as readonly string[]).includes(name)) return
    let props: unknown = undefined
    try {
      const raw = params.get("__props")
      props = raw ? JSON.parse(raw) : undefined
    } catch {
      props = undefined
    }
    const open = overlays.open as (n: OverlayName, p?: unknown) => void
    open(name as OverlayName, props)
  }, [])
}

export function OverlayHost() {
  const open = useOverlays((s) => s.open)
  useDevOverlayQuery()
  return (
    <>
      {(Object.keys(REGISTRY) as OverlayName[]).map((name) => {
        const entry = open[name]
        if (!entry) return null
        const Component = REGISTRY[name] as ComponentType<Record<string, unknown>> | undefined
        if (!Component) return null
        return <Component key={name} {...((entry.props ?? {}) as Record<string, unknown>)} />
      })}
    </>
  )
}
