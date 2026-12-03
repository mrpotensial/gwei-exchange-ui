"use client"

import { useEffect } from 'react'
import { observer } from 'mobx-react-lite'
import { useSpotData } from '@/hooks/api/useSpotData'
import { useSpotWebSocket } from '@/hooks/useSpotWebSocket'
import { latestTradeStore } from '@/stores/LatestTradeStore'
import { FEATURES } from '@/config/features'

interface SpotDataWrapperProps {
  symbol: string
  address?: string // Token address (preferred over symbol for lookups)
  children: React.ReactNode
}

/**
 * SpotDataWrapper - Fetch and sync spot trading data using React Query + WebSocket
 *
 * OPTIMIZED: No blocking skeleton - layout always renders immediately
 * Data loading indicators are handled at individual component level
 *
 * Responsibilities:
 * - Initial data fetch from /api/spot using React Query
 * - Real-time updates via WebSocket (when enabled)
 * - Sync data to latestTradeStore for components that still use it
 * - NEVER block rendering - children always render
 */
const SpotDataWrapper: React.FC<SpotDataWrapperProps> = observer(({ symbol, address, children }) => {
  // Fetch spot data with React Query - no polling when WebSocket enabled
  // Pass address for more reliable token lookup (symbol can be duplicate)
  const { data, isLoading, isError, error } = useSpotData({
    symbol: symbol.toUpperCase(),
    address,
    refetchInterval: FEATURES.DISABLE_SPOT_POLLING ? false : 10000, // Fallback polling if WS disabled
    enabled: true
  })

  // WebSocket for real-time spot updates
  useSpotWebSocket({
    symbol: symbol.toUpperCase(),
    enabled: FEATURES.USE_WEBSOCKET_SPOT,
    pauseWhenHidden: true,
    onUpdate: (spotData) => {
      // Sync WebSocket data to MobX store
      // Note: We only update price and stats, not trades/orderbook (those come from REST)
      latestTradeStore.syncSpotData({
        trades: latestTradeStore.trades, // Keep existing trades
        symbol: spotData.symbol,
        currentPrice: spotData.price,
        monUsdPrice: latestTradeStore.monUsdPrice, // Keep existing MON/USD price
        stats: {
          priceChange24h: spotData.priceChange24h,
          volume24h: spotData.volume24h,
          high24h: spotData.high24h,
          low24h: spotData.low24h,
        },
        orderBook: latestTradeStore.depthData, // Keep existing orderbook
      })
    }
  })

  // Sync React Query data to MobX store for backward compatibility
  useEffect(() => {
    if (data) {
      // Use MobX action to update store (avoids strict-mode warnings)
      latestTradeStore.syncSpotData(data)
    }
  }, [data])

  // Update loading state - components can use this for inline loading indicators
  useEffect(() => {
    latestTradeStore.setLoading(isLoading && !data)
  }, [isLoading, data])

  // Update error state
  useEffect(() => {
    if (isError && !data) {
      latestTradeStore.setError(error?.message || 'Failed to fetch spot data')
    } else {
      latestTradeStore.setError(null)
    }
  }, [isError, error, data])

  // OPTIMIZED: Always render children - no blocking skeleton
  // Individual components handle their own loading states
  // This enables instant page transitions like Uniswap/Jupiter
  return <>{children}</>
})

export default SpotDataWrapper
