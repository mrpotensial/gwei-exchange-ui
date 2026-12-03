"use client"

import { useEffect, useState, type ReactNode } from "react"

import { useTradeView } from "../data/hooks/settings"
import { fusionEnv } from "../lib/env"
import { AlertEventToasts } from "../sections/alerts/toasts"
import { LimitEventToasts } from "../sections/limit/toasts"
import { Toaster } from "../ui"
import { AccountSheet } from "./AccountSheet"
import { ConnectionPill } from "./ConnectionPill"
import { ConnectionSignal } from "./ConnectionSignal"
import { MobileTabBar } from "./MobileTabBar"
import { NetworkSheet } from "./NetworkSheet"
import { OverlayHost } from "./OverlayHost"
import { ServiceWorkerRegistrar } from "./ServiceWorker"
import { Splash } from "./Splash"
import { StatusBar } from "./StatusBar"
import { SystemEffects } from "./SystemEffects"
import { TopBar } from "./TopBar"
import { isDevPath, toastPosition } from "./routes"
import { useShellRoute } from "./hooks"
import { ErrorView, type ErrorKind } from "./ErrorView"

/**
 * The app shell (DESIGN-SYSTEM 2.1 and 2.2). It fills the viewport and never scrolls:
 *
 *   desktop (1024px and wider)   top bar 64 / page area (flex-1) / status bar 32, 8px side padding
 *   mobile                       page area with 16px side padding and 8px top padding, floating glass tab bar
 *
 * The page area is `flex flex-col min-h-0`. A page fills it and scrolls only its own lists.
 * On mobile a scrolling list adds `TABBAR_SPACE` (94px) of bottom padding so its last row clears the tab bar.
 * `/auth/return` has no chrome. `/dev/*` is a scrolling development area.
 */

/**
 * Development only: `?__error=page|notfound|invalid|fatal` shows an error page in place of the page (`fatal` replaces the shell),
 * so a screenshot can show every state of N-Global-Error. A production build ignores it.
 */
function useDevErrorKind(): ErrorKind | null {
  const [kind, setKind] = useState<ErrorKind | null>(null)
  useEffect(() => {
    if (fusionEnv.IS_PRODUCTION) return
    const v = new URLSearchParams(window.location.search).get("__error")
    if (v === "page" || v === "notfound" || v === "invalid" || v === "fatal") setKind(v)
  }, [])
  return kind
}

export function FusionShell({ children }: { children: ReactNode }) {
  const { pathname, fullScreen } = useShellRoute()
  const { view } = useTradeView()
  const devError = useDevErrorKind()
  const content =
    devError && devError !== "fatal" ? <ErrorView kind={devError} address={devError === "invalid" ? "0x3bd359c1119da7da1d913d1c4d2b7c461115433" : undefined} /> : children
  const mounts = (
    <>
      <Toaster desktopPosition={toastPosition(pathname, view)} />
      <OverlayHost />
      <SystemEffects />
      <ConnectionSignal />
      <ServiceWorkerRegistrar />
      <LimitEventToasts />
      <AlertEventToasts />
      <Splash />
    </>
  )

  if (devError === "fatal") {
    return (
      <div className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-fu-ground">
        <ErrorView kind="fatal" onRetry={() => window.location.reload()} />
      </div>
    )
  }

  if (isDevPath(pathname)) {
    return (
      <div className="h-dvh overflow-y-auto">
        {content}
        {mounts}
      </div>
    )
  }

  if (fullScreen) {
    return (
      <div className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-fu-ground pt-[env(safe-area-inset-top)]">
        <div className="flex min-h-0 flex-1 flex-col">{content}</div>
        {mounts}
      </div>
    )
  }

  return (
    <div className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-fu-ground text-fu-14">
      <div className="flex min-h-0 flex-1">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col lg:px-2">
          <TopBar />
          <div id="fusion-page" className="flex min-h-0 flex-1 flex-col px-4 pt-[calc(8px+env(safe-area-inset-top))] lg:px-0 lg:pb-2 lg:pt-0">
            {content}
          </div>
        </main>
      </div>
      <StatusBar />
      <MobileTabBar />
      <ConnectionPill />
      <AccountSheet />
      <NetworkSheet />
      {mounts}
    </div>
  )
}
