/**
 * `alerts` service: price alerts. There is NO backend yet.
 * Default mode: `mock` in development, `off` in a production build.
 *
 * Alerts belong to the account (key: Main wallet address). An alert fires once, then turns off. Limit: 20 alerts (active and triggered).
 * Price unit: the pair quote token (USDC). It does not depend on the chart MON / USD toggle.
 * Push is broken today (VAPID key not public, `/api/web-push/*` has no real auth): see APP-MAP-06-08, F16 and F17.
 */
import { z } from "zod"

import type { Decimal, PairRef, Unsubscribe } from "../types"
import { decimalSchema, pairRefSchema } from "../types"
import type { ServiceFactory } from "./context"

export const alertConditionSchema = z.enum(["above", "below"])
export type AlertCondition = z.infer<typeof alertConditionSchema>

export const priceAlertSchema = z.object({
  id: z.string(),
  pair: pairRefSchema,
  /** "WMON / USDC". */
  pairLabel: z.string(),
  condition: alertConditionSchema,
  /** Decimal string, 6 decimals in the panel. */
  price: decimalSchema,
  status: z.enum(["active", "triggered"]),
  createdAt: z.number(),
  triggeredAt: z.number().nullable(),
  /** The price when it fired ("Now 0.036110"). */
  firedPrice: decimalSchema.nullable(),
})
export type PriceAlert = z.infer<typeof priceAlertSchema>

export const alertListSchema = z.object({
  alerts: z.array(priceAlertSchema),
  /** "2 active, 1 triggered". */
  summary: z.object({ active: z.number().int(), triggered: z.number().int() }),
  /** 20. */
  limit: z.number().int(),
})
export type AlertList = z.infer<typeof alertListSchema>

export const alertPermissionSchema = z.enum([
  /** The browser has not asked yet. */
  "default",
  "granted",
  /** The user blocked it. The panel shows "Notifications are blocked in your browser settings. ..." */
  "denied",
  /** The browser has no Notification API. */
  "unsupported",
  /** iPhone Safari, not installed to the Home Screen. The panel shows the install block. */
  "needs_install",
])
export type AlertPermission = z.infer<typeof alertPermissionSchema>

export interface CreateAlertParams {
  pair: PairRef
  condition: AlertCondition
  price: Decimal
  /**
   * The price the caller shows (the live pair price in the panel). Optional. A mock adapter checks the side against it, so the mock
   * never contradicts the price on screen. A live adapter ignores it: the server checks the side against its own latest price.
   */
  now?: Decimal
}

export interface FiredAlert {
  alert: PriceAlert
  /** Price now. */
  price: Decimal
}

export interface AlertsService {
  /**
   * The wallet-independent alert list for the account.
   * Endpoint needed: `GET /api/alerts` (Turnkey session JWT) response `{ success: true, data: PriceAlert[] }`.
   */
  list(): Promise<AlertList>

  /**
   * Create an alert. The server checks the price side against its own latest price, and the limit of 20.
   * Endpoint needed: `POST /api/alerts` `{ pair, condition, price }` response `{ success: true, data: PriceAlert }`; 422 with the codes below.
   * Errors: `alert_wrong_side` (detail `{ now }`: "Pick a price above 0.034336."), `alert_limit` ("You have 20 alerts. Remove one to add another."),
   * `invalid_input`, `unauthenticated`.
   */
  create(params: CreateAlertParams): Promise<PriceAlert>

  /** Remove an alert. No confirm. Returns the removed alert so the UI can `restore` it in 5 s. Endpoint needed: `DELETE /api/alerts/{id}` (soft delete). */
  remove(id: string): Promise<PriceAlert>

  /** Undo a remove. Endpoint needed: `POST /api/alerts/{id}/restore`. */
  restore(alert: PriceAlert): Promise<PriceAlert>

  /** Notification state for the permission block. Live source: `Notification.permission`, iPhone Safari standalone check. */
  getPermission(): Promise<AlertPermission>

  /**
   * "Turn on notifications": `Notification.requestPermission()`, register the service worker, `pushManager.subscribe`, POST the subscription.
   * Needs `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and a base64url conversion. Returns the new permission.
   */
  enablePush(): Promise<AlertPermission>

  /**
   * An alert fired. Live source: service worker `postMessage` to the visible window. The service worker always shows the system
   * notification as well. Text: title "WMON is above 0.036053 USDC", body "Now 0.036110. Tap to trade."
   */
  subscribeFired(listener: (fired: FiredAlert) => void): Unsubscribe
}

export type AlertsServiceFactory = ServiceFactory<AlertsService>
