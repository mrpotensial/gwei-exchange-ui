/**
 * Mock `alerts` adapter (no backend). Contract: ../contracts/alerts.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md section "alerts".
 * Combine a list scenario and a permission scenario with "+", for example `empty+denied`.
 *
 * List:
 *   default       3 alerts: WMON / USDC Above 0.036053 Active, APR / USDC Below 0.1250 Active, CHOG / USDC Above 0.0030 Triggered. "2 active, 1 triggered".
 *   empty         no alerts
 *   limit         20 alerts. `create` rejects with `alert_limit`.
 *   fired         `subscribeFired` emits "WMON is above 0.036053 USDC", now 0.036110, 3 s after the subscription
 *   loading, error  reads never resolve, or reject with `unavailable`
 * Permission:
 *   ask (default) `getPermission` returns "default"
 *   denied, granted, needs-install ("needs_install": iPhone Safari outside the Home Screen app)
 *
 * `create` checks the side against `params.now` (the price on screen) or, without it, the mock pair price (WMON / USDC 0.034336):
 * Above must be higher, Below lower, else `alert_wrong_side` with `detail.now`. `enablePush` grants permission unless the scenario is denied or needs-install.
 */
import { ALERTS_LIMIT } from "../../lib/constants"
import { shortAddress } from "../../lib/format"
import type { AdapterContext, AlertList, AlertsService, PriceAlert } from "../contracts"
import { alertsStore, mockPairPrice } from "../fixtures/alerts"
import { mockTokenByAddress } from "../fixtures/market"
import { cmpDecimal, isDecimal, truncateDecimal } from "../live/swap.math"
import { ServiceError, isAddress } from "../types"
import { hasScenario, mockLatency } from "./_infra"

const SVC = "alerts" as const
const WRITE_MS = 300
const PUSH_MS = 600
const FIRED_DELAY_MS = 3_000
/** The price that the fired alert reports. */
const FIRED_PRICE = "0.036110"

function listOf(alerts: PriceAlert[]): AlertList {
  return {
    alerts,
    summary: { active: alerts.filter((a) => a.status === "active").length, triggered: alerts.filter((a) => a.status === "triggered").length },
    limit: ALERTS_LIMIT,
  }
}

export function createMockAlertsService(_ctx: AdapterContext): AlertsService {
  let firedOnce = false
  let counter = 100

  return {
    list: () => mockLatency(SVC, () => listOf(alertsStore().get().alerts)),

    create: (params) =>
      mockLatency(
        SVC,
        () => {
          const store = alertsStore()
          if (!isDecimal(params.price) || cmpDecimal(params.price, "0") <= 0) throw new ServiceError("invalid_input", "Enter a price above zero.")
          if (store.get().alerts.length >= ALERTS_LIMIT) throw new ServiceError("alert_limit", `You have ${ALERTS_LIMIT} alerts. Remove one to add another.`)
          const now = params.now && isDecimal(params.now) ? params.now : mockPairPrice(params.pair)
          if (now !== null) {
            const wrong = params.condition === "above" ? cmpDecimal(params.price, now) <= 0 : cmpDecimal(params.price, now) >= 0
            if (wrong) {
              throw new ServiceError("alert_wrong_side", `Pick a price ${params.condition === "above" ? "above" : "below"} ${truncateDecimal(now, 6)}.`, { detail: { now: truncateDecimal(now, 6) } })
            }
          }
          const base = isAddress(params.pair.base) ? mockTokenByAddress(params.pair.base) : undefined
          const quote = isAddress(params.pair.quote) ? mockTokenByAddress(params.pair.quote) : undefined
          counter += 1
          const alert: PriceAlert = {
            id: `alert-${counter}`,
            pair: params.pair,
            pairLabel: `${base?.symbol ?? shortAddress(params.pair.base)} / ${quote?.symbol ?? "USDC"}`,
            condition: params.condition,
            price: params.price,
            status: "active",
            createdAt: Date.now(),
            triggeredAt: null,
            firedPrice: null,
          }
          store.update((s) => ({ ...s, alerts: [alert, ...s.alerts] }))
          return alert
        },
        { ms: WRITE_MS },
      ),

    remove: (id) =>
      mockLatency(
        SVC,
        () => {
          const store = alertsStore()
          const alert = store.get().alerts.find((a) => a.id === id)
          if (!alert) throw new ServiceError("not_found", "Mock: no alert with this id.")
          store.update((s) => ({ ...s, alerts: s.alerts.filter((a) => a.id !== id), removed: [alert, ...s.removed] }))
          return alert
        },
        { ms: 120 },
      ),

    restore: (alert) =>
      mockLatency(
        SVC,
        () => {
          const store = alertsStore()
          if (!store.get().alerts.some((a) => a.id === alert.id)) {
            store.update((s) => ({ ...s, alerts: [...s.alerts, alert].sort((a, b) => b.createdAt - a.createdAt), removed: s.removed.filter((r) => r.id !== alert.id) }))
          }
          return alert
        },
        { ms: 120 },
      ),

    getPermission: () => mockLatency(SVC, () => alertsStore().get().permission, { ms: 60 }),

    enablePush: () =>
      mockLatency(
        SVC,
        () => {
          const store = alertsStore()
          const current = store.get().permission
          if (current === "default") store.update((s) => ({ ...s, permission: "granted" }))
          return store.get().permission
        },
        { ms: PUSH_MS },
      ),

    subscribeFired(listener) {
      if (!hasScenario(SVC, "fired") || firedOnce) return () => undefined
      const timer = setTimeout(() => {
        if (firedOnce) return
        const store = alertsStore()
        const target = store.get().alerts.find((a) => a.status === "active")
        if (!target) return
        firedOnce = true
        const fired: PriceAlert = { ...target, status: "triggered", triggeredAt: Date.now(), firedPrice: FIRED_PRICE }
        store.update((s) => ({ ...s, alerts: s.alerts.map((a) => (a.id === target.id ? fired : a)) }))
        listener({ alert: fired, price: FIRED_PRICE })
      }, FIRED_DELAY_MS)
      return () => clearTimeout(timer)
    },
  }
}
