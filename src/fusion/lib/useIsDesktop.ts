"use client"

import { useSyncExternalStore } from "react"

/** The desktop shell starts at 1024px. Below it the app uses the mobile layout. */
export const DESKTOP_QUERY = "(min-width: 1024px)"

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {}
  const mq = window.matchMedia(DESKTOP_QUERY)
  mq.addEventListener("change", onChange)
  return () => mq.removeEventListener("change", onChange)
}

function getSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
  return window.matchMedia(DESKTOP_QUERY).matches
}

/**
 * True at 1024px and wider. Use it only for heavy widgets (the TradingView chart) and for
 * components whose markup differs between layouts. For everything else use CSS (`hidden lg:flex`).
 * The server render and the first client render return false, then the hook updates.
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
