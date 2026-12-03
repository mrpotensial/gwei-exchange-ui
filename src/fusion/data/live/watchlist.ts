/**
 * Live `watchlist` adapter. Contract: ../contracts/watchlist.ts. One store:
 *
 * - Logged out: the device list, localStorage `STORAGE_KEYS.watchlist` (`coinFavorites`). Items are `{ id, kind, address, addedAt }`.
 *   Entries of the old v1 format (strings such as "spot-WMON", keyed by symbol) are ignored: a symbol is not unique.
 * - Logged in: the account list, localStorage `fusion:watchlist:<account key>`, where the account key is the Main wallet address
 *   (never the active wallet). Today this device copy is the source of truth: `/api/favorites` is NOT called (`SERVER_SYNC_READY`).
 * - At login the device list merges into the account list and the device list is cleared (`mergeLocal`). The clear is safe because the
 *   account list holds every item. `list()` merges once per page life by itself, so the shell does not have to call it.
 *
 * Why no server sync: `/api/favorites` keeps favorites in a Map per route module and per instance. `DELETE /api/favorites/{id}` has its own
 * empty Map, so it answers 200 and removes nothing (the star came back after the next list), a second instance returns `[]`, and no call
 * is authenticated. Syncing there would lose unstars and, after the login merge, the device stars. When an authenticated, persistent
 * watchlist endpoint exists, set `SERVER_SYNC_READY` to `true`. The server code below is kept for that day. It sends only what the route
 * accepts today: spot `{ userAddress, type: "spot", token0: <address>, pairAddress: <address> }` and lend
 * `{ userAddress, type: "lending", lendingAddress: <address> }`. The account list then lives on the server and is not cleared from the device
 * until every item is acknowledged.
 *
 * Deviation from the contract text: the contract says toggle writes the device store first. This adapter writes the account list
 * when logged in, so that a device shared by two accounts never shows one account's list to the other.
 */
import { z } from "zod"

import { STORAGE_KEYS } from "../../lib/constants"
import { ServiceError, isAddress, parseResponse, type Address } from "../types"
import { watchlistId, watchlistItemSchema, type AdapterContext, type WatchlistItem, type WatchlistRef, type WatchlistService } from "../contracts"
import { apiRequest, errorForResponse, seg } from "./market.http"

/** `false` until an authenticated, persistent watchlist endpoint exists. See the header. */
const SERVER_SYNC_READY = false

const ACCOUNT_CACHE_PREFIX = "fusion:watchlist:"

const accountCacheKey = (accountKey: string) => `${ACCOUNT_CACHE_PREFIX}${accountKey.toLowerCase()}`

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

/** The stored items, or `null` when nothing is stored or storage is blocked. Bad and legacy entries are dropped. */
function readItems(key: string): WatchlistItem[] | null {
  const s = storage()
  if (!s) return null
  try {
    const raw = s.getItem(key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    const items: WatchlistItem[] = []
    for (const entry of parsed) {
      const r = watchlistItemSchema.safeParse(entry)
      if (r.success) items.push({ ...r.data, address: r.data.address.toLowerCase() as Address })
    }
    return items
  } catch {
    return null
  }
}

/** `true` when the list reached storage. `false` when storage is full or blocked: the list then lives in the query cache for this page. */
function writeItems(key: string, items: WatchlistItem[]): boolean {
  try {
    const s = storage()
    if (!s) return false
    s.setItem(key, JSON.stringify(items))
    return true
  } catch {
    return false
  }
}

const newestFirst = (items: WatchlistItem[]) => [...items].sort((a, b) => b.addedAt - a.addedAt)

const favoriteSchema = z
  .object({
    id: z.union([z.string(), z.number()]).transform((v) => String(v)),
    type: z.string(),
    token0: z.string().nullish(),
    lendingAddress: z.string().nullish(),
    createdAt: z.string().nullish(),
  })
  .passthrough()
const favoriteListSchema = z.object({ data: z.array(favoriteSchema) }).passthrough()
const favoriteOneSchema = z.object({ data: favoriteSchema.nullish() }).passthrough()

export function createLiveWatchlistService(ctx: AdapterContext): WatchlistService {
  const listeners = new Set<() => void>()
  /** `${account key}|${item id}` to the id the favorites route gave the entry. */
  const serverIds = new Map<string, string>()
  const merges = new Map<string, Promise<void>>()
  let storageHooked = false

  const emit = () => listeners.forEach((l) => l())

  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEYS.watchlist || e.key.startsWith(ACCOUNT_CACHE_PREFIX)) emit()
  }

  function hookStorage() {
    if (storageHooked || typeof window === "undefined") return
    window.addEventListener("storage", onStorage)
    storageHooked = true
  }
  function unhookStorage() {
    if (!storageHooked || listeners.size > 0 || typeof window === "undefined") return
    window.removeEventListener("storage", onStorage)
    storageHooked = false
  }

  const readDevice = () => readItems(STORAGE_KEYS.watchlist) ?? []
  const writeDevice = (items: WatchlistItem[]) => writeItems(STORAGE_KEYS.watchlist, items)

  function toItem(f: z.infer<typeof favoriteSchema>): WatchlistItem | null {
    const addedAt = f.createdAt ? Date.parse(f.createdAt) : NaN
    const at = Number.isFinite(addedAt) ? addedAt : 0
    if (f.type === "spot" && f.token0 && isAddress(f.token0)) {
      const address = f.token0.toLowerCase() as Address
      return { id: watchlistId({ kind: "spot", address }), kind: "spot", address, addedAt: at }
    }
    if ((f.type === "lending" || f.type === "lend") && f.lendingAddress && isAddress(f.lendingAddress)) {
      const address = f.lendingAddress.toLowerCase() as Address
      return { id: watchlistId({ kind: "lend", address }), kind: "lend", address, addedAt: at }
    }
    return null
  }

  async function fetchServer(accountKey: string): Promise<WatchlistItem[]> {
    const source = "GET /api/favorites"
    const res = await apiRequest(`/api/favorites?userAddress=${encodeURIComponent(accountKey)}`)
    if (!res.ok) throw errorForResponse(res, source)
    const body = parseResponse(favoriteListSchema, res.body, source)
    const items: WatchlistItem[] = []
    for (const f of body.data) {
      const item = toItem(f)
      if (!item) continue
      serverIds.set(`${accountKey.toLowerCase()}|${item.id}`, f.id)
      if (!items.some((i) => i.id === item.id)) items.push(item)
    }
    return newestFirst(items)
  }

  async function postFavorite(accountKey: string, ref: WatchlistRef): Promise<void> {
    const source = "POST /api/favorites"
    const address = ref.address.toLowerCase()
    const body =
      ref.kind === "spot"
        ? { userAddress: accountKey, type: "spot", token0: address, pairAddress: address }
        : { userAddress: accountKey, type: "lending", lendingAddress: address }
    const res = await apiRequest("/api/favorites", { method: "POST", body })
    if (!res.ok) throw errorForResponse(res, source)
    const parsed = favoriteOneSchema.safeParse(res.body)
    const id = parsed.success ? parsed.data.data?.id : undefined
    if (id) serverIds.set(`${accountKey.toLowerCase()}|${watchlistId(ref)}`, id)
  }

  async function deleteFavorite(serverId: string): Promise<void> {
    const res = await apiRequest(`/api/favorites/${seg(serverId)}`, { method: "DELETE" })
    // 404 means it is gone already.
    if (!res.ok && res.status !== 404) throw errorForResponse(res, "DELETE /api/favorites/{id}")
  }

  /** True after a merge into the account list failed to write (storage full). No further merge runs on this page. */
  let mergeBlocked = false

  /** Device list into the account list on this device (no server). The union keeps the older `addedAt` of an item in both. */
  function mergeIntoAccountCache(accountKey: string): void {
    if (mergeBlocked) return
    const device = readDevice()
    if (device.length === 0) return
    const account = readItems(accountCacheKey(accountKey)) ?? []
    const byId = new Map(account.map((i) => [i.id, i]))
    for (const item of device) {
      const have = byId.get(item.id)
      if (!have) byId.set(item.id, item)
      else if (item.addedAt > 0 && (have.addedAt === 0 || item.addedAt < have.addedAt)) byId.set(item.id, { ...have, addedAt: item.addedAt })
    }
    // Write the account list first. The device list is cleared only after that write worked: a full or blocked storage keeps the
    // device items, and the next merge tries again.
    if (!writeItems(accountCacheKey(accountKey), newestFirst([...byId.values()]))) {
      // Storage is full or blocked. Keep the device list and stop: an emit here would refetch, merge, fail and emit again.
      mergeBlocked = true
      return
    }
    writeDevice([])
    emit()
  }

  async function doMerge(accountKey: string): Promise<void> {
    if (!SERVER_SYNC_READY) return mergeIntoAccountCache(accountKey)
    const device = readDevice()
    if (device.length === 0) return
    const server = await fetchServer(accountKey)
    const have = new Set(server.map((i) => i.id))
    for (const item of device) {
      if (have.has(item.id)) continue
      await postFavorite(accountKey, { kind: item.kind, address: item.address })
    }
    // Every item reached the account. The device list has done its job.
    writeDevice([])
    writeItems(accountCacheKey(accountKey), await fetchServer(accountKey).catch(() => newestFirst([...server, ...device.filter((d) => !have.has(d.id))])))
    emit()
  }

  function ensureMerged(accountKey: string): Promise<void> {
    const key = accountKey.toLowerCase()
    if (readDevice().length === 0) return Promise.resolve()
    const existing = merges.get(key)
    if (existing) return existing
    const run = doMerge(accountKey).finally(() => {
      merges.delete(key)
    })
    merges.set(key, run)
    return run
  }

  return {
    async list() {
      const accountKey = ctx.getAccountKey()
      if (!accountKey) return newestFirst(readDevice())
      await ensureMerged(accountKey).catch(() => undefined)
      if (!SERVER_SYNC_READY) return newestFirst(readItems(accountCacheKey(accountKey)) ?? [])
      try {
        const items = await fetchServer(accountKey)
        writeItems(accountCacheKey(accountKey), items)
        return items
      } catch (e) {
        const cached = readItems(accountCacheKey(accountKey))
        if (cached) return newestFirst(cached)
        throw e
      }
    },

    async toggle(ref) {
      const address = ref.address.toLowerCase() as Address
      const id = watchlistId({ kind: ref.kind, address })
      const accountKey = ctx.getAccountKey()

      if (!accountKey) {
        const items = readDevice()
        const exists = items.some((i) => i.id === id)
        writeDevice(exists ? items.filter((i) => i.id !== id) : [{ id, kind: ref.kind, address, addedAt: Date.now() }, ...items])
        emit()
        return !exists
      }

      await ensureMerged(accountKey).catch(() => undefined)
      let current: WatchlistItem[]
      if (!SERVER_SYNC_READY) {
        current = readItems(accountCacheKey(accountKey)) ?? []
      } else {
        try {
          current = await fetchServer(accountKey)
        } catch {
          current = readItems(accountCacheKey(accountKey)) ?? []
        }
      }
      const exists = current.some((i) => i.id === id)
      let next: WatchlistItem[]
      if (!SERVER_SYNC_READY) {
        next = exists ? current.filter((i) => i.id !== id) : [{ id, kind: ref.kind, address, addedAt: Date.now() }, ...current]
      } else if (exists) {
        const serverId = serverIds.get(`${accountKey.toLowerCase()}|${id}`)
        if (!serverId) throw new ServiceError("not_found", "The saved item has no server id yet.", { retryable: true })
        await deleteFavorite(serverId)
        serverIds.delete(`${accountKey.toLowerCase()}|${id}`)
        next = current.filter((i) => i.id !== id)
      } else {
        await postFavorite(accountKey, { kind: ref.kind, address })
        next = [{ id, kind: ref.kind, address, addedAt: Date.now() }, ...current]
      }
      writeItems(accountCacheKey(accountKey), next)
      emit()
      return !exists
    },

    async mergeLocal() {
      const accountKey = ctx.getAccountKey()
      if (!accountKey) return
      await ensureMerged(accountKey)
    },

    subscribe(listener) {
      listeners.add(listener)
      hookStorage()
      return () => {
        listeners.delete(listener)
        unhookStorage()
      }
    },
  }
}
