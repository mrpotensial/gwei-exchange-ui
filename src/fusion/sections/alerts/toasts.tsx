"use client"

/**
 * `AlertEventToasts`: mount ONCE in the shell (`FusionShell`). It listens for a fired alert and wires Undo. The toasts are kit toasts.
 * A fired alert arrives from the service worker (`postMessage({ type: "fusion:alert-fired", alert, price })`, `public/sw.js`) through
 * `useAlertEvents`. The worker also shows the system notification (macOS banner, iPhone lock screen), so the toast is the in-app copy.
 * The alerts service is `mock` in development and `off` in production: with it off nothing mounts.
 */
import { useCallback } from "react"

import { isEnabled, useAlertEvents, useIsLoggedIn, type FiredAlert } from "@/fusion/data"
import { alertToasts } from "./toast-store"
import { useAlertToastRestore } from "./toast-view"

function AlertToastRuntime() {
  const loggedIn = useIsLoggedIn()
  const onFired = useCallback(
    (fired: FiredAlert) => {
      // Alerts belong to the account: a fired message for a logged out device has nobody to tell.
      if (!loggedIn) return
      alertToasts.fired(fired.alert, fired.price)
    },
    [loggedIn]
  )
  useAlertEvents(onFired)
  useAlertToastRestore()
  return null
}

export function AlertEventToasts() {
  if (!isEnabled("alerts")) return null
  return <AlertToastRuntime />
}
