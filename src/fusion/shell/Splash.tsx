"use client"

import { useEffect, useState } from "react"

import { useIdentity } from "../data"
import { fusionEnv } from "../lib/env"

/** The splash stays at least this long (no flash) and at most this long (the app never waits on a slow session check). */
const MIN_MS = 250
const MAX_MS = 1200
const FADE_MS = 200

/** Set when the splash has shown once in this page life. A later mount (the not-found page mounts its own shell) skips it. */
let shown = false

/** Development only: `?__splash=1` keeps the splash on screen, so a screenshot can show it. A production build ignores it. */
function heldByDevQuery(): boolean {
  if (fusionEnv.IS_PRODUCTION || typeof window === "undefined") return false
  return new URLSearchParams(window.location.search).has("__splash")
}

const CSS = `
@keyframes fu-blob-a{0%,100%{transform:translateX(-6px)}50%{transform:translateX(6px)}}
@keyframes fu-blob-b{0%,100%{transform:translateX(6px)}50%{transform:translateX(-6px)}}
.fu-blob-a{animation:fu-blob-a 1.8s ease-in-out infinite}
.fu-blob-b{animation:fu-blob-b 1.8s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){.fu-blob-a,.fu-blob-b{animation:none;transform:none}}
`

/**
 * The splash screen (N-Global-Splash, N-Global-Splash-Mobile): the two Gwei blobs moving left and right in a 1.8 s loop and the
 * "gwei" wordmark on the ground surface. It is in the server HTML, so it is the first paint. It goes when the shell has hydrated and the
 * session check has answered. Reduce Motion stops the blobs. Role "status" with the label "Loading Gwei".
 */
export function Splash() {
  const { status } = useIdentity()
  const [phase, setPhase] = useState<"show" | "fade" | "gone">(shown ? "gone" : "show")
  const [minDone, setMinDone] = useState(false)
  const [maxDone, setMaxDone] = useState(false)

  useEffect(() => {
    if (phase === "gone") return
    const min = setTimeout(() => setMinDone(true), MIN_MS)
    const max = setTimeout(() => setMaxDone(true), MAX_MS)
    return () => {
      clearTimeout(min)
      clearTimeout(max)
    }
  }, [phase])

  // Leave when the minimum time has passed and the session check has answered, or when the cap is reached.
  const canLeave = minDone && (status !== "loading" || maxDone)
  useEffect(() => {
    if (phase === "show" && canLeave && !heldByDevQuery()) setPhase("fade")
  }, [phase, canLeave])
  useEffect(() => {
    if (phase !== "fade") return
    const t = setTimeout(() => {
      shown = true
      setPhase("gone")
    }, FADE_MS)
    return () => clearTimeout(t)
  }, [phase])

  if (phase === "gone") return null
  return (
    <div
      role="status"
      aria-label="Loading Gwei"
      className="fusion-layer fixed inset-0 z-[100] box-border flex items-center justify-center bg-fu-ground pb-8 transition-opacity ease-out motion-reduce:transition-none"
      style={{ opacity: phase === "fade" ? 0 : 1, transitionDuration: `${FADE_MS}ms`, pointerEvents: phase === "fade" ? "none" : "auto" }}
    >
      <style>{CSS}</style>
      <div className="flex flex-col items-center gap-4">
        <svg width="88" height="69" viewBox="0 0 114 89" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
          <path
            className="fu-blob-a"
            d="M42.301 86.639C29.6601 86.608 0.925338 55.4355 0.660687 43.2269C0.396035 31.0184 30.4681 -0.591255 43.4022 0.0219059C56.3364 0.635066 83.9011 30.3509 84.7499 42.852C85.5987 55.353 54.942 86.6701 42.301 86.639Z"
            fill="#FFBC33"
          />
          <path
            className="fu-blob-b"
            d="M70.6194 88.1262C57.9784 88.0952 29.2437 56.9227 28.979 44.7141C28.7144 32.5055 58.7865 0.895926 71.7206 1.50909C84.6547 2.12225 112.219 31.8381 113.068 44.3391C113.917 56.8402 83.2603 88.1572 70.6194 88.1262Z"
            fill="#FFAB00"
          />
        </svg>
        <span className="text-fu-28 font-extrabold tracking-[-0.02em] text-fu-text">gwei</span>
      </div>
    </div>
  )
}
