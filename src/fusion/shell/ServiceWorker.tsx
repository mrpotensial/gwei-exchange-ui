"use client"

import { useEffect } from "react"

import { fusionEnv } from "../lib/env"

/**
 * Registers `/sw.js` in a production build. It has no markup: the install dialog and the update card are overlays
 * (`system` service). `PWAManager` (version 1) registers the same file for the v1 routes. Never mount both on one page.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!fusionEnv.IS_PRODUCTION || !("serviceWorker" in navigator)) return
    let timer: ReturnType<typeof setInterval> | undefined
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        void reg.update()
        timer = setInterval(() => void reg.update(), 60 * 60 * 1000)
      })
      .catch(() => undefined)
    return () => {
      if (timer) clearInterval(timer)
    }
  }, [])
  return null
}
