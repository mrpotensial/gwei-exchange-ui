/**
 * Live `alerts` adapter. Contract: ../contracts/alerts.ts.
 *
 * There is NO alerts backend yet (default mode: `mock` in development, `off` in production). This file holds the part that works in the
 * browser today, and calls the planned routes for the rest:
 *
 * Browser (real):
 * - `getPermission`: `Notification.permission`, plus "needs_install" on iPhone Safari outside the Home Screen app and "unsupported"
 *   when the browser has no Notification, service worker or PushManager.
 * - `enablePush`: `Notification.requestPermission()`, registers `/sw.js`, `pushManager.subscribe` with the VAPID key, then
 *   `POST /api/web-push/subscribe`. The key comes from `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. When it is missing the method rejects with
 *   `unavailable` BEFORE it asks for permission. (`src/env.mjs` declares the variable. `.env.local` must set it.)
 * - `subscribeFired`: a message from the service worker `{ type: "fusion:alert-fired", alert, price }` (see `firedMessageSchema`). The
 *   service worker `public/sw.js` posts it on each `push` event to every visible window. (`public/notification-sw.js` only imports `/sw.js`, for
 *   subscriptions that registered the old file.)
 *
 * Planned routes (a Next 404 gives an empty list, or `unavailable` for a write):
 *   GET /api/alerts, POST /api/alerts, DELETE /api/alerts/{id}, POST /api/alerts/{id}/restore
 * All of them need the Turnkey session on the server (APP-MAP-06-08 A4). The adapter sends no credentials of its own.
 */
import { z } from "zod"

import { ALERTS_LIMIT } from "../../lib/constants"
import { alertListSchema, priceAlertSchema, type AdapterContext, type AlertList, type AlertPermission, type AlertsService, type FiredAlert, type PriceAlert } from "../contracts"
import { ServiceError, decimalSchema, parseResponse } from "../types"
import { apiRequest, errorCode, errorForResponse, isRouteMissing, seg } from "./market.http"

const SERVICE_WORKER_URL = "/sw.js"

/** The VAPID public key. A static reference, so Next inlines it in the browser bundle. */
const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""

export const firedMessageSchema = z.object({
  type: z.literal("fusion:alert-fired"),
  alert: priceAlertSchema,
  /** The price when it fired ("Now 0.036110"). */
  price: decimalSchema,
})

const alertsResponseSchema = z.object({ data: z.array(priceAlertSchema) }).passthrough()
const alertResponseSchema = z.object({ data: priceAlertSchema }).passthrough()

/** `urlBase64ToUint8Array`: the VAPID key is base64url, `pushManager.subscribe` wants bytes. */
export function vapidKeyToBytes(key: string): Uint8Array<ArrayBuffer> {
  const padded = `${key}${"=".repeat((4 - (key.length % 4)) % 4)}`.replace(/-/g, "+").replace(/_/g, "/")
  const raw = atob(padded)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i)
  return out
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true
}

/** The permission state for the block in the alert panel. */
export function readPushPermission(): AlertPermission {
  if (typeof window === "undefined") return "unsupported"
  // iPhone Safari gives Web Push to a Home Screen app only.
  if (isIosDevice() && !isStandalone()) return "needs_install"
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported"
  const p = Notification.permission
  return p === "granted" ? "granted" : p === "denied" ? "denied" : "default"
}

function summarize(alerts: PriceAlert[]): AlertList {
  return {
    alerts,
    summary: { active: alerts.filter((a) => a.status === "active").length, triggered: alerts.filter((a) => a.status === "triggered").length },
    limit: ALERTS_LIMIT,
  }
}

/** The current price that the server sends with an `alert_wrong_side` error. */
function nowFrom(body: unknown): string | null {
  if (!body || typeof body !== "object") return null
  const b = body as { now?: unknown; detail?: { now?: unknown }; error?: { now?: unknown; detail?: { now?: unknown } } }
  const v = b.detail?.now ?? b.now ?? (typeof b.error === "object" ? (b.error?.now ?? b.error?.detail?.now) : undefined)
  return typeof v === "string" || typeof v === "number" ? String(v) : null
}

export function createLiveAlertsService(ctx: AdapterContext): AlertsService {
  function requireAccount(): string {
    const key = ctx.getAccountKey()
    if (!key) throw new ServiceError("unauthenticated", "Log in to use alerts.")
    return key
  }

  const missing = () => new ServiceError("unavailable", "The alerts service is not available yet.", { retryable: false })

  return {
    async list() {
      requireAccount()
      const source = "GET /api/alerts"
      const res = await apiRequest("/api/alerts")
      if (isRouteMissing(res)) return summarize([])
      if (!res.ok) throw errorForResponse(res, source)
      const body = parseResponse(alertsResponseSchema, res.body, source)
      return parseResponse(alertListSchema, summarize(body.data), `${source} (normalised)`)
    },

    async create(params) {
      requireAccount()
      const source = "POST /api/alerts"
      const res = await apiRequest("/api/alerts", { method: "POST", body: { pair: params.pair, condition: params.condition, price: params.price } })
      if (isRouteMissing(res)) throw missing()
      if (!res.ok) {
        const code = errorCode(res.body)
        if (code === "alert_wrong_side") throw new ServiceError("alert_wrong_side", "The price is on the wrong side of the current price.", { detail: { now: nowFrom(res.body) } })
        if (code === "alert_limit") throw new ServiceError("alert_limit", `You have ${ALERTS_LIMIT} alerts. Remove one to add another.`)
        throw errorForResponse(res, source)
      }
      return parseResponse(alertResponseSchema, res.body, source).data
    },

    async remove(id) {
      requireAccount()
      const source = "DELETE /api/alerts/{id}"
      const res = await apiRequest(`/api/alerts/${seg(id)}`, { method: "DELETE" })
      if (isRouteMissing(res)) throw missing()
      if (!res.ok) throw errorForResponse(res, source)
      return parseResponse(alertResponseSchema, res.body, source).data
    },

    async restore(alert) {
      requireAccount()
      const source = "POST /api/alerts/{id}/restore"
      const res = await apiRequest(`/api/alerts/${seg(alert.id)}/restore`, { method: "POST", body: {} })
      if (isRouteMissing(res)) throw missing()
      if (!res.ok) throw errorForResponse(res, source)
      return parseResponse(alertResponseSchema, res.body, source).data
    },

    async getPermission() {
      return readPushPermission()
    },

    async enablePush() {
      const current = readPushPermission()
      // Nothing to ask: the browser cannot do it, or the user must install the app first, or the user said no.
      if (current === "unsupported" || current === "needs_install" || current === "denied") return current
      const accountKey = requireAccount()
      if (!VAPID_PUBLIC_KEY) {
        throw new ServiceError("unavailable", "Web Push is not configured: NEXT_PUBLIC_VAPID_PUBLIC_KEY is missing.", { retryable: false })
      }
      if (current === "default") {
        const result = await Notification.requestPermission()
        if (result !== "granted") return result === "denied" ? "denied" : "default"
      }
      let subscription: PushSubscription
      try {
        const registration = await navigator.serviceWorker.register(SERVICE_WORKER_URL)
        await navigator.serviceWorker.ready
        subscription =
          (await registration.pushManager.getSubscription()) ??
          (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKeyToBytes(VAPID_PUBLIC_KEY) }))
      } catch (e) {
        throw new ServiceError("unavailable", "Could not subscribe this browser to notifications.", { cause: e, retryable: true })
      }
      const json = subscription.toJSON()
      const p256dhKey = json.keys?.p256dh
      const authKey = json.keys?.auth
      if (!json.endpoint || !p256dhKey || !authKey) throw new ServiceError("unavailable", "The push subscription has no keys.", { retryable: true })
      const source = "POST /api/web-push/subscribe"
      const res = await apiRequest("/api/web-push/subscribe", {
        method: "POST",
        body: { walletAddress: accountKey, endpoint: json.endpoint, authKey, p256dhKey, userAgent: navigator.userAgent },
      })
      if (!res.ok) throw errorForResponse(res, source)
      return "granted"
    },

    subscribeFired(listener) {
      if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return () => undefined
      const handler = (event: MessageEvent) => {
        const parsed = firedMessageSchema.safeParse(event.data)
        if (parsed.success) {
          const fired: FiredAlert = { alert: parsed.data.alert, price: parsed.data.price }
          listener(fired)
        }
      }
      navigator.serviceWorker.addEventListener("message", handler)
      return () => navigator.serviceWorker.removeEventListener("message", handler)
    },
  }
}
