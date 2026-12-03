"use client"

import { usePathname } from "next/navigation"
import { useCallback, useEffect, useRef } from "react"

import { useAppStatus, useIdentity, useSessionExpired } from "../data"
import { openLogin, openSearch, overlays } from "../state/overlays"

/** Wait before the install dialog opens, so it does not cover the first screen. */
const INSTALL_DELAY_MS = 8_000

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
}

/**
 * Effects without markup:
 * - "/" opens the search overlay (not while the user types in a field).
 * - A session that ends opens "Welcome back" with "Your session ended."; so does a session that ended before the page loaded.
 * - The install dialog (Chromium), the iOS "Add to Home Screen" sheet and the update card open when the system service says they can show.
 * - A route change closes the account sheet and the network sheet.
 */
export function SystemEffects() {
  const pathname = usePathname()
  const { status } = useIdentity()

  // "/" shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      openSearch()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Session ended: while the page is open, and when the page loads with a stale session marker.
  const onExpired = useCallback(() => openLogin({ expired: true, reason: "expired" }), [])
  useSessionExpired(onExpired)
  const expiredAtLoad = useRef(false)
  useEffect(() => {
    if (status === "expired" && !expiredAtLoad.current) {
      expiredAtLoad.current = true
      openLogin({ expired: true, reason: "expired" })
    }
    if (status === "loggedIn") expiredAtLoad.current = false
  }, [status])

  // Install dialog and update card. Each effect closes only what it opened, so a development `?__overlay=` still works.
  const app = useAppStatus()
  const canShowInstall = (app.canInstall || app.canGuide) && !app.installed
  const installOpened = useRef(false)
  useEffect(() => {
    if (!canShowInstall) {
      if (installOpened.current) overlays.close("install")
      installOpened.current = false
      return
    }
    const t = setTimeout(() => {
      installOpened.current = true
      overlays.open("install")
    }, INSTALL_DELAY_MS)
    return () => clearTimeout(t)
  }, [canShowInstall])
  const updateOpened = useRef(false)
  useEffect(() => {
    if (app.updateAvailable) {
      updateOpened.current = true
      overlays.open("update")
    } else {
      if (updateOpened.current) overlays.close("update")
      updateOpened.current = false
    }
  }, [app.updateAvailable])

  // Sheets close on navigation.
  useEffect(() => {
    overlays.close("account")
    overlays.close("network")
  }, [pathname])

  return null
}
