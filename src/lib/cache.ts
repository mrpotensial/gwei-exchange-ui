import { LRUCache } from 'lru-cache'

type CacheKey = string
type CacheValue = any

// Keys whose expiry is fixed at write time. A read never extends them.
const fixedExpiryKeys = new Set<CacheKey>()

const cache = new LRUCache<CacheKey, CacheValue>({
  max: 500, // Maximum number of items
  ttl: 1000 * 60 * 5, // 5 minutes default TTL
  // v1 callers rely on this: a read keeps an entry alive. Short-TTL entries opt out with `fixedExpiry`.
  updateAgeOnGet: true,
  updateAgeOnHas: false,
  dispose: (_value, key) => {
    fixedExpiryKeys.delete(key)
  },
})

export function getCached<T>(key: string): T | undefined {
  const value = fixedExpiryKeys.has(key)
    ? cache.get(key, { updateAgeOnGet: false })
    : cache.get(key)
  return value as T | undefined
}

export interface SetCachedOptions {
  /**
   * Hard expiry. With the default (sliding) age, every read resets the entry's clock, so an entry that is read more
   * often than its TTL never expires. Set this for data that must be fresh (quotes, prices, pair stats).
   */
  fixedExpiry?: boolean
}

export function setCached<T>(key: string, value: T, ttl?: number, options?: SetCachedOptions): void {
  cache.set(key, value, { ttl })
  // set() on an existing key runs dispose for the old value, so mark the key after the write.
  if (options?.fixedExpiry) fixedExpiryKeys.add(key)
  else fixedExpiryKeys.delete(key)
}

export function invalidateCache(pattern: string): void {
  const keys = Array.from(cache.keys())
  keys.forEach(key => {
    if (key.includes(pattern)) {
      cache.delete(key)
    }
  })
}

export function clearCache(): void {
  cache.clear()
}

export function getCacheStats() {
  return {
    size: cache.size,
    max: cache.max,
    calculatedSize: cache.calculatedSize,
  }
}

export { cache }
