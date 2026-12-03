/**
 * Live system adapter. Contract: ../contracts/system.ts. It has no backend: every method reads the browser or a manager.
 *
 * - Explorer links: from `ctx` (monadscan.com on chain 143). Synchronous.
 * - Copy: `navigator.clipboard`, then `execCommand("copy")`.
 * - Connection: the shared `wsManager` (src/lib/api/websocket.ts) and the browser online and offline events.
 *   `wsManager` emits only "connected" and "disconnected", and it keeps its retry count private. The adapter counts the
 *   "disconnected" events since the last "connected": each one is one failed attempt. The manager retries 10 times (1 s doubling to 30 s),
 *   so the 11th event means it gave up. Change wanted in `wsManager`: a `reconnecting` event with the real attempt (see the reply).
 *   Until the first connect has answered, the state is "reconnecting" attempt 1: prices have not arrived, so they are grey too.
 * - Gas estimate: `eth_gasPrice` (see ./_gas.ts).
 * - PWA: `beforeinstallprompt`, the service worker registration (waiting worker, `updatefound`) and the v1 localStorage keys
 *   `pwa-hide-popup-until`, `pwa-installed` and `pwa-update-dismissed`. The service worker itself is registered by `ServiceWorkerRegistrar` in the shell (production).
 * - Health: `GET /api/health`.
 *
 * Nothing touches `window` at creation. The first call to a connection or PWA method starts the listeners. They live as long as the page.
 */
import { wsManager } from "@/lib/api/websocket"

import { z } from "zod"

import {
  connectionStateSchema,
  healthSchema,
  pwaStateSchema,
  type AdapterContext,
  type ConnectionState,
  type Health,
  type PwaState,
  type SystemService,
} from "../contracts"
import { isServiceError, parseResponse } from "../types"
import { readGasEstimate } from "./_gas"
import { httpGet } from "./_http"

/** The retry limit of `wsManager` (`RECONNECT_CONFIG.maxRetries`). It is not exported, so it is mirrored here. */
const MAX_ATTEMPTS = 10

const KEY_HIDE_UNTIL = "pwa-hide-popup-until"
const KEY_INSTALLED = "pwa-installed"
const KEY_UPDATE_DISMISSED = "pwa-update-dismissed"
const DAY_MS = 86_400_000
const UPDATE_DISMISS_MS = DAY_MS
const APPLY_UPDATE_TIMEOUT_MS = 3_000

const healthBodySchema = z.object({ status: z.string(), version: z.string().nullish() })

/** The Chromium install prompt event. Not in the DOM lib. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

function safeGet(key: string): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(key, value)
  } catch {
    /* blocked storage: the choice lasts for this page life only */
  }
}

export function createLiveSystemService(ctx: AdapterContext): SystemService {
  // -------------------------------------------------------------------------------------------------------------
  // Connection
  // -------------------------------------------------------------------------------------------------------------
  const connectionListeners = new Set<(state: ConnectionState) => void>()
  let connection: ConnectionState = { status: "reconnecting", attempt: 1, maxAttempts: MAX_ATTEMPTS }
  let failures = 0
  let started = false

  const browserOffline = () => typeof navigator !== "undefined" && navigator.onLine === false

  function setConnection(next: ConnectionState): void {
    const parsed = parseResponse(connectionStateSchema, next, "system.connection")
    if (parsed.status === connection.status && parsed.attempt === connection.attempt) return
    connection = parsed
    connectionListeners.forEach((l) => l(connection))
  }

  const live = (): ConnectionState => ({ status: "live", attempt: null, maxAttempts: MAX_ATTEMPTS })
  const offline = (): ConnectionState => ({ status: "offline", attempt: null, maxAttempts: MAX_ATTEMPTS })
  const reconnecting = (attempt: number): ConnectionState => ({ status: "reconnecting", attempt: Math.min(Math.max(attempt, 1), MAX_ATTEMPTS), maxAttempts: MAX_ATTEMPTS })

  function onSocketEvent(event: { event: string; data: { status?: string } }): void {
    if (event.event !== "connection") return
    if (event.data.status === "connected") {
      failures = 0
      setConnection(browserOffline() ? offline() : live())
      return
    }
    failures += 1
    if (browserOffline() || failures > MAX_ATTEMPTS) setConnection(offline())
    else setConnection(reconnecting(failures))
  }

  function start(): void {
    if (started || typeof window === "undefined") return
    started = true
    wsManager.subscribe(onSocketEvent as Parameters<typeof wsManager.subscribe>[0])
    window.addEventListener("offline", () => setConnection(offline()))
    window.addEventListener("online", () => {
      failures = 0
      if (!wsManager.isAlive()) {
        setConnection(reconnecting(1))
        wsManager.connect()
      } else {
        setConnection(live())
      }
    })
    const status = wsManager.getStatus()
    connection = browserOffline() ? offline() : status === "connected" ? live() : reconnecting(1)
    startPwa()
  }

  // -------------------------------------------------------------------------------------------------------------
  // PWA
  // -------------------------------------------------------------------------------------------------------------
  const pwaListeners = new Set<(state: PwaState) => void>()
  let deferredPrompt: BeforeInstallPromptEvent | null = null
  let waitingWorker: ServiceWorker | null = null
  let closedThisSession = false
  let installedThisSession = false
  let pwaStarted = false

  function platform(): PwaState["platform"] {
    if (typeof window === "undefined") return "other"
    if ("onbeforeinstallprompt" in window) return "chromium"
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : ""
    const iPadOs = typeof navigator !== "undefined" && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1
    return /iPad|iPhone|iPod/.test(ua) || iPadOs ? "ios" : "other"
  }

  function isInstalled(): boolean {
    if (typeof window === "undefined") return false
    const standalone = window.matchMedia?.("(display-mode: standalone)").matches === true
    const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
    return standalone || iosStandalone || installedThisSession || safeGet(KEY_INSTALLED) !== null
  }

  function hiddenUntilFuture(): boolean {
    const until = safeGet(KEY_HIDE_UNTIL)
    if (!until) return false
    const t = new Date(until).getTime()
    return Number.isFinite(t) && t > Date.now()
  }

  function updateDismissedRecently(): boolean {
    const raw = safeGet(KEY_UPDATE_DISMISSED)
    const t = raw ? Number(raw) : NaN
    return Number.isFinite(t) && Date.now() - t < UPDATE_DISMISS_MS
  }

  function pwaState(): PwaState {
    const installed = isInstalled()
    return parseResponse(
      pwaStateSchema,
      {
        platform: platform(),
        installed,
        canPrompt: !installed && deferredPrompt !== null && !closedThisSession && !hiddenUntilFuture(),
        canGuide: platform() === "ios" && !installed && !closedThisSession && !hiddenUntilFuture(),
        updateAvailable: waitingWorker !== null && !updateDismissedRecently(),
      },
      "system.pwa",
    )
  }

  const emitPwa = () => {
    const state = pwaState()
    pwaListeners.forEach((l) => l(state))
  }

  function watchRegistration(reg: ServiceWorkerRegistration | undefined): void {
    if (!reg) return
    if (reg.waiting && navigator.serviceWorker.controller) {
      waitingWorker = reg.waiting
      emitPwa()
    }
    reg.addEventListener("updatefound", () => {
      const worker = reg.installing
      if (!worker) return
      worker.addEventListener("statechange", () => {
        // "installed" with a controller means an older worker still serves the page: a new version waits.
        if (worker.state === "installed" && navigator.serviceWorker.controller) {
          waitingWorker = worker
          emitPwa()
        }
      })
    })
  }

  function startPwa(): void {
    if (pwaStarted || typeof window === "undefined") return
    pwaStarted = true
    window.addEventListener("beforeinstallprompt", (event) => {
      // Keep the event so the install button can use it later. Without this the browser shows its own mini bar.
      event.preventDefault()
      deferredPrompt = event as BeforeInstallPromptEvent
      emitPwa()
    })
    window.addEventListener("appinstalled", () => {
      installedThisSession = true
      safeSet(KEY_INSTALLED, "true")
      deferredPrompt = null
      emitPwa()
    })
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.getRegistration().then(watchRegistration, () => undefined)
      // `ready` resolves when a registration is active, also one that `PWAManager` creates after this point.
      void navigator.serviceWorker.ready.then(watchRegistration, () => undefined)
    }
  }

  // -------------------------------------------------------------------------------------------------------------
  // Service
  // -------------------------------------------------------------------------------------------------------------
  return {
    explorerTxUrl: (txHash: string) => ctx.explorerTxUrl(txHash),
    explorerAddressUrl: (address: string) => ctx.explorerAddressUrl(address),

    async copy(text: string): Promise<void> {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text)
          return
        } catch {
          /* permission denied or not a secure context: fall through */
        }
      }
      if (typeof document === "undefined") throw new Error("Clipboard is not available.")
      const area = document.createElement("textarea")
      area.value = text
      area.setAttribute("readonly", "")
      area.style.position = "fixed"
      area.style.opacity = "0"
      document.body.appendChild(area)
      area.select()
      try {
        if (!document.execCommand("copy")) throw new Error("Copy was refused.")
      } finally {
        document.body.removeChild(area)
      }
    },

    async getConnection(): Promise<ConnectionState> {
      start()
      return connection
    },

    subscribeConnection(listener) {
      start()
      connectionListeners.add(listener)
      return () => {
        connectionListeners.delete(listener)
      }
    },

    async reconnect(): Promise<void> {
      start()
      failures = 0
      setConnection(browserOffline() ? offline() : reconnecting(1))
      wsManager.disconnect()
      await new Promise<void>((resolve) => setTimeout(resolve, 100))
      wsManager.connect()
    },

    getGasEstimate: () => readGasEstimate(ctx),

    async getPwaState(): Promise<PwaState> {
      start()
      return pwaState()
    },

    subscribePwa(listener) {
      start()
      pwaListeners.add(listener)
      return () => {
        pwaListeners.delete(listener)
      }
    },

    async promptInstall(): Promise<"accepted" | "dismissed"> {
      const event = deferredPrompt
      if (!event) return "dismissed"
      await event.prompt()
      const choice = await event.userChoice
      deferredPrompt = null
      if (choice.outcome === "accepted") {
        installedThisSession = true
        safeSet(KEY_INSTALLED, "true")
      } else {
        // A declined browser prompt hides the dialog for 3 days.
        safeSet(KEY_HIDE_UNTIL, new Date(Date.now() + 3 * DAY_MS).toISOString())
      }
      emitPwa()
      return choice.outcome
    },

    async dismissInstall(kind): Promise<void> {
      if (kind === "later") safeSet(KEY_HIDE_UNTIL, new Date(Date.now() + 7 * DAY_MS).toISOString())
      else if (kind === "declined") safeSet(KEY_HIDE_UNTIL, new Date(Date.now() + 3 * DAY_MS).toISOString())
      else closedThisSession = true
      emitPwa()
    },

    async applyUpdate(): Promise<void> {
      const worker = waitingWorker
      if (worker) {
        const changed = new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true })
          setTimeout(resolve, APPLY_UPDATE_TIMEOUT_MS)
        })
        worker.postMessage({ type: "SKIP_WAITING" })
        await changed
      }
      window.location.reload()
    },

    async dismissUpdate(): Promise<void> {
      safeSet(KEY_UPDATE_DISMISSED, String(Date.now()))
      emitPwa()
    },

    async getHealth(): Promise<Health> {
      try {
        const res = await httpGet("/api/health", { timeoutMs: 8_000 })
        if (!res.ok) return parseResponse(healthSchema, { ok: false, version: null }, "system.getHealth")
        const body = parseResponse(healthBodySchema, res.body, "GET /api/health")
        return parseResponse(healthSchema, { ok: body.status === "healthy", version: body.version ?? null }, "system.getHealth")
      } catch (error) {
        // Unreachable is an answer for a health check: not ok. A changed response shape still fails loudly.
        if (isServiceError(error) && error.code === "parse") throw error
        return parseResponse(healthSchema, { ok: false, version: null }, "system.getHealth")
      }
    },
  }
}
