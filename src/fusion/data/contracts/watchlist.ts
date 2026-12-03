/**
 * `watchlist` service: one store for the saved tokens.
 *
 * - Logged out: device only (localStorage `STORAGE_KEYS.watchlist`, key `coinFavorites`).
 * - Logged in: syncs through the backend favorites API, keyed by the ACCOUNT KEY (Main wallet address), not the active wallet.
 *   Switching the active wallet must not change the watchlist.
 * - On login the device list merges into the account list (`mergeLocal`).
 * - Items key by token address: `spot:<address>` and `lend:<address>`. Symbols are not unique across 664 tokens. No seeded defaults.
 *
 * The backend favorites API has no auth today: any `userAddress` can read and write any list (APP-MAP-01-02, 0.2).
 * The sync half is a backend blocker. The device half works now, so the default mode is `live` (device store).
 */
import { z } from "zod"

import type { Address, Unsubscribe } from "../types"
import { addressSchema } from "../types"
import type { ServiceFactory } from "./context"

export const watchlistKindSchema = z.enum(["spot", "lend"])
export type WatchlistKind = z.infer<typeof watchlistKindSchema>

export interface WatchlistRef {
  kind: WatchlistKind
  /** Token address (spot) or reserve token address (lend). */
  address: Address
}

export const watchlistItemSchema = z.object({
  /** `spot:<address>` or `lend:<address>`, address in lower case. */
  id: z.string(),
  kind: watchlistKindSchema,
  address: addressSchema,
  /** ms. */
  addedAt: z.number(),
})
export type WatchlistItem = z.infer<typeof watchlistItemSchema>

export function watchlistId(ref: WatchlistRef): string {
  return `${ref.kind}:${ref.address.toLowerCase()}`
}

export interface WatchlistService {
  /**
   * The saved items, newest first. Replaces `watchlist.has(id)`: the hook checks membership in this list.
   * Live source: device store, plus `GET /api/favorites?userAddress=<accountKey>` when logged in.
   * Endpoint needed: an authenticated same-origin `GET /api/watchlist` (Turnkey session JWT, keyed by `organization_id`) that returns
   * `{ success: true, data: [{ id, kind, address, addedAt }] }`.
   */
  list(): Promise<WatchlistItem[]>

  /**
   * Add or remove an item. Returns `true` when the item is now saved. Writes the device store first, then syncs when logged in.
   * Endpoint needed: `PUT /api/watchlist/{id}` and `DELETE /api/watchlist/{id}` (authenticated, idempotent).
   */
  toggle(ref: WatchlistRef): Promise<boolean>

  /** Merge the device list into the account list. Call it after login. Live source: `POST /api/watchlist/merge` `{ items }` (endpoint needed). */
  mergeLocal(): Promise<void>

  /** Fires when the list changes (this tab or another tab). */
  subscribe(listener: () => void): Unsubscribe
}

export type WatchlistServiceFactory = ServiceFactory<WatchlistService>
