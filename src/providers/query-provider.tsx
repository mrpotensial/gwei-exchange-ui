"use client"

/**
 * React Query Provider with Industrial Standard Configuration
 * Handles server state management, caching, and background sync
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { useState, type ReactNode } from 'react'

// ============================================================================
// Query Client Configuration
// ============================================================================

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Stale-while-revalidate strategy
        staleTime: 5 * 1000, // Consider data stale after 5s
        gcTime: 10 * 60 * 1000, // Cache for 10 minutes (formerly cacheTime)

        // Retry configuration
        retry: (failureCount, error) => {
          // Don't retry on 4xx errors except 429 (rate limit)
          if (error instanceof Error && 'statusCode' in error) {
            const statusCode = (error as any).statusCode
            if (statusCode >= 400 && statusCode < 500 && statusCode !== 429) {
              return false
            }
          }
          // Retry up to 3 times for other errors
          return failureCount < 3
        },
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),

        // Refetch configuration
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        refetchOnMount: true,

        // Network mode
        networkMode: 'online',
      },
      mutations: {
        retry: false, // Don't retry mutations by default
        networkMode: 'online',
      },
    },
  })
}

let browserQueryClient: QueryClient | undefined = undefined

function getQueryClient() {
  if (typeof window === 'undefined') {
    // Server: always make a new query client
    return makeQueryClient()
  } else {
    // Browser: make a new query client if we don't already have one
    if (!browserQueryClient) browserQueryClient = makeQueryClient()
    return browserQueryClient
  }
}

// ============================================================================
// Provider Component
// ============================================================================

export function QueryProvider({ children }: { children: ReactNode }) {
  // NOTE: Avoid useState when initializing the query client if you don't
  // have a suspense boundary between this and the code that may suspend.
  const queryClient = getQueryClient()

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_RQ_DEVTOOLS === '1' && (
        <ReactQueryDevtools
          initialIsOpen={false}
          buttonPosition="bottom-right"
          position="bottom"
        />
      )}
    </QueryClientProvider>
  )
}

// ============================================================================
// Query Keys Factory
// ============================================================================

/**
 * Centralized query keys for type safety and cache invalidation
 * Following React Query best practices
 */
export const queryKeys = {
  // Price Feed
  priceFeed: {
    all: ['price-feed'] as const,
    realtime: (pair: string) => [...queryKeys.priceFeed.all, 'realtime', pair] as const,
    candles: (pair: string, params?: any) =>
      [...queryKeys.priceFeed.all, 'candles', pair, params] as const,
    current: (pairAddress: string) =>
      [...queryKeys.priceFeed.all, 'current', pairAddress] as const,
    ohlcv: (pairAddress: string, params?: any) =>
      [...queryKeys.priceFeed.all, 'ohlcv', pairAddress, params] as const,
  },

  // Tokens
  tokens: {
    all: ['tokens'] as const,
    symbols: () => [...queryKeys.tokens.all, 'symbols'] as const,
    market: (params?: any) => [...queryKeys.tokens.all, 'market', params] as const,
    tokenMarket: (symbol: string) => [...queryKeys.tokens.all, 'market', symbol] as const,
    trending: (params?: any) => [...queryKeys.tokens.all, 'trending', params] as const,
    gainers: (params?: any) => [...queryKeys.tokens.all, 'gainers', params] as const,
    losers: (params?: any) => [...queryKeys.tokens.all, 'losers', params] as const,
    metadata: (address: string) => [...queryKeys.tokens.all, 'metadata', address.toLowerCase()] as const,
  },

  // Pairs & Pools
  pairs: {
    all: ['pairs'] as const,
    list: (params?: any) => [...queryKeys.pairs.all, 'list', params] as const,
    byDex: (dex: string, params?: any) => [...queryKeys.pairs.all, 'dex', dex, params] as const,
  },

  pools: {
    all: ['pools'] as const,
    detail: (pairAddress: string) => [...queryKeys.pools.all, 'detail', pairAddress] as const,
    ohlcv: (pairAddress: string, params?: any) =>
      [...queryKeys.pools.all, 'ohlcv', pairAddress, params] as const,
    list: (params?: any) => [...queryKeys.pools.all, 'list', params] as const,
  },

  // User Data
  balances: {
    all: (address: string) => ['balances', address] as const,
    summary: (address: string) => [...queryKeys.balances.all(address), 'summary'] as const,
    token: (address: string, token: string) =>
      [...queryKeys.balances.all(address), 'token', token] as const,
  },

  orders: {
    all: (address: string) => ['orders', address] as const,
    open: (address: string, params?: any) =>
      [...queryKeys.orders.all(address), 'open', params] as const,
    history: (address: string, params?: any) =>
      [...queryKeys.orders.all(address), 'history', params] as const,
    fills: (address: string, params?: any) =>
      [...queryKeys.orders.all(address), 'fills', params] as const,
    stats: (address: string, params?: any) =>
      [...queryKeys.orders.all(address), 'stats', params] as const,
  },

  positions: {
    all: (address: string) => ['positions', address] as const,
    open: (address: string) => [...queryKeys.positions.all(address), 'open'] as const,
    history: (address: string, params?: any) =>
      [...queryKeys.positions.all(address), 'history', params] as const,
    summary: (address: string) => [...queryKeys.positions.all(address), 'summary'] as const,
  },

  // Analytics
  analytics: {
    all: ['analytics'] as const,
    gasStats: (params?: any) => [...queryKeys.analytics.all, 'gas-stats', params] as const,
    routerComparison: (params?: any) =>
      [...queryKeys.analytics.all, 'router-comparison', params] as const,
    volume: (params?: any) => [...queryKeys.analytics.all, 'volume', params] as const,
  },

  // Health
  health: {
    all: ['health'] as const,
    status: () => [...queryKeys.health.all, 'status'] as const,
    detailed: () => [...queryKeys.health.all, 'detailed'] as const,
    dexIndexer: () => [...queryKeys.health.all, 'dex-indexer'] as const,
  },
} as const
