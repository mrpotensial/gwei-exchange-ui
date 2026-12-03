/**
 * Mock watchlist fixtures. Mock mode only.
 *
 * Boards (N-Markets-Watchlist, G-Search, N-Markets-Search-Mobile): two spot items, WMON and USDC, and no lend item. The Watchlist tab
 * shows them in order of 24h volume ("2 tokens in your watchlist"). Both addresses are the real ones from the market fixtures.
 * Before 2026-10-08 the seed held WMON, APR, CHOG and tWMON2, which did not match the boards.
 */
import { FAUCET_TOKENS } from "../../lib/constants"
import { watchlistId, type WatchlistItem } from "../contracts"
import { dataParts, createMockStore, type MockStore } from "../mock/_infra"
import type { Address } from "../types"
import { mockTokenBySymbol } from "./market"

const at = (hour: number, minute: number) => Date.UTC(2026, 9, 6, hour, minute)

function spot(symbol: string, addedAt: number): WatchlistItem | null {
  const t = mockTokenBySymbol(symbol)
  if (!t) return null
  const address = t.address.toLowerCase() as Address
  return { id: watchlistId({ kind: "spot", address }), kind: "spot", address, addedAt }
}

/** A lend item. No scenario seeds one today: the boards star no Lend market. */
export function lend(symbol: string, addedAt: number): WatchlistItem | null {
  const t = FAUCET_TOKENS.find((f) => f.symbol === symbol)
  if (!t) return null
  const address = t.address.toLowerCase() as Address
  return { id: watchlistId({ kind: "lend", address }), kind: "lend", address, addedAt }
}

/** The default list, newest first. */
export function seedWatchlist(): WatchlistItem[] {
  if (dataParts("watchlist").includes("empty")) return []
  return [spot("WMON", at(9, 30)), spot("USDC", at(9, 20))].filter((i): i is WatchlistItem => i !== null)
}

let store: MockStore<WatchlistItem[]> | null = null

/** The watchlist store. Created on first use, so a factory never reads the scenario at creation time. */
export function watchlistStore(): MockStore<WatchlistItem[]> {
  if (!store) store = createMockStore<WatchlistItem[]>("watchlist", seedWatchlist)
  return store
}
