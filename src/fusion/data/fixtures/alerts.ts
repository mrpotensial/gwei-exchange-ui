/**
 * Mock price alert fixtures and the store. Mock mode only.
 *
 * Boards (N-Alerts-List):
 *   WMON / USDC  Above 0.036053  Active     7 Oct 14:20
 *   APR / USDC   Below 0.1250    Active     6 Oct 09:05
 *   CHOG / USDC  Above 0.0030    Triggered  7 Oct 11:42
 * Summary "2 active, 1 triggered". Limit 20. Mock pair price for WMON / USDC: 0.034336 (a price above it is "Above", below it is "Below").
 * The fired alert of the `fired` scenario: "WMON is above 0.036053 USDC", now 0.036110.
 */
import { ALERTS_LIMIT } from "../../lib/constants"
import type { AlertPermission, PriceAlert } from "../contracts"
import { dataParts, createMockStore, type MockStore } from "../mock/_infra"
import { divDecimal, mulDecimal, truncateDecimal } from "../live/swap.math"
import type { PairRef } from "../types"
import { MOCK_TOKENS, MOCK_USDC, mockPairAddress, mockTokenBySymbol } from "./market"

export interface AlertsMockState {
  alerts: PriceAlert[]
  /** Removed alerts, for `restore`. */
  removed: PriceAlert[]
  permission: AlertPermission
}

const at = (day: number, hour: number, minute: number) => Date.UTC(2026, 9, day, hour, minute)

/** The pair price in quote units. A USDC quote counts as 1 USD, like the pair stats of the market mock. */
export function mockPairPrice(pair: PairRef): string | null {
  const base = MOCK_TOKENS.find((t) => t.address === pair.base.toLowerCase())
  const quote = MOCK_TOKENS.find((t) => t.address === pair.quote.toLowerCase()) ?? MOCK_USDC
  if (!base?.price) return null
  if (quote.address === MOCK_USDC.address) return base.price
  return quote.price ? divDecimal(base.price, quote.price, 12) : null
}

function alertFor(id: string, symbol: string, condition: "above" | "below", price: string, status: "active" | "triggered", createdAt: number, triggeredAt: number | null, firedPrice: string | null): PriceAlert {
  const base = mockTokenBySymbol(symbol)!
  return {
    id,
    pair: { base: base.address, quote: MOCK_USDC.address, pairAddress: mockPairAddress(base.address, MOCK_USDC.address) },
    pairLabel: `${symbol} / USDC`,
    condition,
    price,
    status,
    createdAt,
    triggeredAt,
    firedPrice,
  }
}

function defaultAlerts(): PriceAlert[] {
  return [
    alertFor("alert-1", "WMON", "above", "0.036053", "active", at(7, 14, 20), null, null),
    alertFor("alert-2", "APR", "below", "0.1250", "active", at(6, 9, 5), null, null),
    alertFor("alert-3", "CHOG", "above", "0.0030", "triggered", at(5, 18, 0), at(7, 11, 42), "0.003012"),
  ]
}

/** 20 alerts: the three of the board and 17 active ones on other tokens. */
function fullAlerts(): PriceAlert[] {
  const extra = MOCK_TOKENS.filter((t) => !["WMON", "APR", "CHOG", "USDC"].includes(t.symbol) && t.price).slice(0, ALERTS_LIMIT - 3)
  return [
    ...defaultAlerts(),
    ...extra.map((t, i) => alertFor(`alert-${i + 4}`, t.symbol, "above", truncateDecimal(mulDecimal(t.price!, "1.05"), 6), "active", at(5, 8, i), null, null)),
  ]
}

/** Initial state for the current scenario. Combine a list part and a permission part, for example `empty+denied`. */
export function seedAlerts(): AlertsMockState {
  const parts = dataParts("alerts")
  const permission: AlertPermission = parts.includes("denied") ? "denied" : parts.includes("granted") ? "granted" : parts.includes("needs-install") ? "needs_install" : "default"
  const alerts = parts.includes("empty") ? [] : parts.includes("limit") ? fullAlerts() : defaultAlerts()
  return { alerts, removed: [], permission }
}

let store: MockStore<AlertsMockState> | null = null

/** The alerts store. Created on first use, so a factory never reads the scenario at creation time. */
export function alertsStore(): MockStore<AlertsMockState> {
  if (!store) store = createMockStore<AlertsMockState>("alerts", seedAlerts)
  return store
}
