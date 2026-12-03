/**
 * Mock `watchlist` adapter. Contract: ../contracts/watchlist.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md section "watchlist".
 *
 *   default   2 spot items (WMON, USDC), newest first (the boards star these two)
 *   empty     no items ("Your watchlist is empty")
 *   loading   `list` never resolves
 *   error     `list` rejects with `unavailable`
 *
 * One store per page life, shared by every caller: a toggle shows in every list. `mergeLocal` does nothing (there is no device list).
 */
import { watchlistId, type AdapterContext, type WatchlistItem, type WatchlistService } from "../contracts"
import { watchlistStore } from "../fixtures/watchlist"
import type { Address } from "../types"
import { mockLatency } from "./_infra"

const SVC = "watchlist" as const
const WRITE_MS = 120

const newestFirst = (items: WatchlistItem[]) => [...items].sort((a, b) => b.addedAt - a.addedAt)

export function createMockWatchlistService(_ctx: AdapterContext): WatchlistService {
  return {
    list: () => mockLatency(SVC, () => newestFirst(watchlistStore().get())),

    toggle: (ref) =>
      mockLatency(
        SVC,
        () => {
          const address = ref.address.toLowerCase() as Address
          const id = watchlistId({ kind: ref.kind, address })
          const store = watchlistStore()
          const exists = store.get().some((i) => i.id === id)
          store.update((items) => (exists ? items.filter((i) => i.id !== id) : [{ id, kind: ref.kind, address, addedAt: Date.now() }, ...items]))
          return !exists
        },
        { ms: WRITE_MS },
      ),

    mergeLocal: () => mockLatency(SVC, () => undefined, { ms: WRITE_MS }),

    subscribe: (listener) => watchlistStore().subscribe(listener),
  }
}
