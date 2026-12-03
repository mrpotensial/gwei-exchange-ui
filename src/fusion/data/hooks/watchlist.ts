/**
 * Watchlist hooks. Contract: ../contracts/watchlist.ts. One store: the device when logged out, the account (Main wallet key) when logged in.
 * The live adapter merges the device list into the account list by itself at the first list read after login.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"

import { watchlistId, type WatchlistItem, type WatchlistKind, type WatchlistRef, type WatchlistService } from "../contracts"
import { keys } from "../keys"
import { useAccountKey, useService } from "../ServicesProvider"
import type { Address } from "../types"

/** One subscription for all components. A star in each of 52 rows must not add 52 listeners. */
const syncs = new WeakMap<WatchlistService, { count: number; off: () => void }>()

function useWatchlistSync(svc: WatchlistService, queryClient: QueryClient) {
  useEffect(() => {
    let entry = syncs.get(svc)
    if (!entry) {
      entry = { count: 0, off: svc.subscribe(() => void queryClient.invalidateQueries({ queryKey: keys.watchlist.all })) }
      syncs.set(svc, entry)
    }
    entry.count += 1
    const mine = entry
    return () => {
      mine.count -= 1
      if (mine.count <= 0) {
        mine.off()
        syncs.delete(svc)
      }
    }
  }, [svc, queryClient])
}

/** The saved items, newest first. Also works logged out (device list). Refreshes when another tab changes the list. */
export function useWatchlist() {
  const svc = useService("watchlist")
  const accountKey = useAccountKey()
  const queryClient = useQueryClient()
  useWatchlistSync(svc, queryClient)
  return useQuery({ queryKey: keys.watchlist.list(accountKey), queryFn: () => svc.list(), staleTime: 30_000 })
}

/** Is the item saved? `false` while the list loads. */
export function useIsWatched(ref: WatchlistRef | null | undefined): boolean {
  const { data } = useWatchlist()
  if (!ref || !data) return false
  const id = watchlistId(ref)
  return data.some((item) => item.id === id)
}

/**
 * The addresses of the saved items of one kind, newest first. Pass it to `useMarketTokens({ tab: "watchlist", addresses })`.
 * `undefined` while the list loads.
 */
export function useWatchedAddresses(kind: WatchlistKind): Address[] | undefined {
  const { data } = useWatchlist()
  return useMemo(() => data?.filter((i) => i.kind === kind).map((i) => i.address), [data, kind])
}

/** Star toggle. Updates the cache at once and rolls back on error. `mutateAsync` resolves with `true` when the item is now saved. */
export function useToggleWatch() {
  const svc = useService("watchlist")
  const queryClient = useQueryClient()
  const accountKey = useAccountKey()
  return useMutation({
    mutationFn: (ref: WatchlistRef) => svc.toggle(ref),
    onMutate: async (ref) => {
      const key = keys.watchlist.list(accountKey)
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<WatchlistItem[]>(key)
      const id = watchlistId(ref)
      const next = previous?.some((i) => i.id === id)
        ? previous.filter((i) => i.id !== id)
        : [{ id, kind: ref.kind, address: ref.address, addedAt: Date.now() }, ...(previous ?? [])]
      queryClient.setQueryData(key, next)
      return { previous, key }
    },
    onError: (_e, _ref, ctx) => {
      if (ctx) queryClient.setQueryData(ctx.key, ctx.previous)
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: keys.watchlist.all }),
  })
}

/** Merges the device list into the account list. The live adapter does it by itself, so call this only to force it right after login. */
export function useMergeWatchlist() {
  const svc = useService("watchlist")
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: () => svc.mergeLocal(), onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.watchlist.all }) })
}
