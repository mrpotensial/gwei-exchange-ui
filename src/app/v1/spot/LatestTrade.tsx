"use client"

import React, { useState, useMemo, useRef, useEffect, useCallback } from "react"
import { observer } from "mobx-react-lite"
import { latestTradeStore } from "@/stores/LatestTradeStore"
import orderTypeStore from "@/stores/orderTypeStore"
import { ArrowUp, ArrowDown, Radio, Plus, Minus } from "lucide-react"
import { cn } from "@/lib/utils"

type ViewFilter = "all" | "buy" | "sell"
type StickyPosition = "none" | "top" | "bottom"

// Grouping options for different price scales
const GROUPING_OPTIONS = [
  { label: "0.0001", value: 0.0001 },
  { label: "0.001", value: 0.001 },
  { label: "0.01", value: 0.01 },
  { label: "0.1", value: 0.1 },
  { label: "1", value: 1 },
]


/**
 * Group orders by price with specified precision
 */
function groupOrdersByPrice(
  orders: { price: number; volume: number }[],
  grouping: number,
  side: "buy" | "sell"
): { price: number; volume: number; orderCount: number }[] {
  const grouped = new Map<number, { volume: number; count: number }>()

  orders.forEach((order) => {
    // Round price to grouping precision
    const groupedPrice = side === "buy"
      ? Math.floor(order.price / grouping) * grouping
      : Math.ceil(order.price / grouping) * grouping

    const existing = grouped.get(groupedPrice) || { volume: 0, count: 0 }
    grouped.set(groupedPrice, {
      volume: existing.volume + order.volume,
      count: existing.count + 1,
    })
  })

  return Array.from(grouped.entries())
    .map(([price, data]) => ({
      price,
      volume: data.volume,
      orderCount: data.count,
    }))
    .sort((a, b) => side === "buy" ? b.price - a.price : a.price - b.price)
}

/**
 * LatestTrades - Backpack-style Order Book
 *
 * Features:
 * - Unified scroll for asks and bids with spread in center
 * - Recenter button to scroll to spread
 * - Buy/Sell volume percentage indicator
 * - Filter buttons: All, Buy only, Sell only
 * - Grouping/scale selector for price precision
 */
const LatestTrades: React.FC = observer(() => {
  const {
    depthData,
    initialLoading,
    trades,
    currentSymbol,
    currentPrice,
    monUsdPrice,
    orderBookSource,
    quoteCurrency,
  } = latestTradeStore

  const [activeTab, setActiveTab] = useState<"orderbook" | "trades">("orderbook")
  const [viewFilter, setViewFilter] = useState<ViewFilter>("all")
  const [grouping, setGrouping] = useState<number>(0.0001)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const spreadRef = useRef<HTMLDivElement>(null)
  const asksContainerRef = useRef<HTMLDivElement>(null)
  const [isAutoScrollEnabled, setIsAutoScrollEnabled] = useState(true)
  const [stickyPosition, setStickyPosition] = useState<StickyPosition>("none")
  const [showRecenter, setShowRecenter] = useState(false)

  // Toggle quote currency (shared with TradingView chart)
  const toggleQuoteCurrency = () => {
    latestTradeStore.setQuoteCurrency(quoteCurrency === "MON" ? "USD" : "MON")
  }

  // Handle orderbook price click - sets limit price
  const handlePriceClick = (price: number) => {
    // Always set price in MON terms (native orderbook unit)
    orderTypeStore.setLimitPriceFromOrderbook(price)
  }

  // Process and group orderbook data
  const { asks, bids, spread, spreadPercent, maxVolume, buyVolume, sellVolume } = useMemo(() => {
    const rawAsks = depthData.sell || []
    const rawBids = depthData.buy || []

    // Group by price - no limit, show all available levels
    const askData = groupOrdersByPrice(rawAsks, grouping, "sell")
    const bidData = groupOrdersByPrice(rawBids, grouping, "buy")

    // Calculate spread
    const bestAsk = askData[0]?.price || 0
    const bestBid = bidData[0]?.price || 0
    const spreadVal = bestAsk > 0 && bestBid > 0 ? bestAsk - bestBid : 0
    const spreadPct = bestAsk > 0 && bestBid > 0 ? (spreadVal / bestAsk) * 100 : 0

    // Calculate max volume for bar widths
    const allVolumes = [...askData, ...bidData].map((d) => d.volume)
    const maxVol = Math.max(...allVolumes, 1)

    // Calculate total volumes for percentage
    const totalBuyVol = bidData.reduce((sum, d) => sum + d.volume, 0)
    const totalSellVol = askData.reduce((sum, d) => sum + d.volume, 0)

    return {
      asks: askData.reverse(), // Reverse so lowest ask is at bottom (near spread)
      bids: bidData,
      spread: spreadVal,
      spreadPercent: spreadPct,
      maxVolume: maxVol,
      buyVolume: totalBuyVol,
      sellVolume: totalSellVol,
    }
  }, [depthData, grouping])

  // Calculate buy/sell percentage
  const buyPercentage = useMemo(() => {
    const total = buyVolume + sellVolume
    return total > 0 ? (buyVolume / total) * 100 : 50
  }, [buyVolume, sellVolume])

  // Scroll to center - position spread exactly at 50% of visible area
  const scrollToCenter = useCallback(() => {
    if (spreadRef.current && scrollContainerRef.current && asksContainerRef.current) {
      const container = scrollContainerRef.current
      const spreadElement = spreadRef.current
      const containerHeight = container.clientHeight
      const spreadTop = spreadElement.offsetTop
      const spreadHeight = spreadElement.clientHeight

      // Center the spread exactly in the middle of the container
      const targetScroll = spreadTop - (containerHeight / 2) + (spreadHeight / 2)

      container.scrollTo({
        top: targetScroll,
        behavior: "smooth",
      })

      setStickyPosition("none")
      setShowRecenter(false)
    }
  }, [])

  // Auto-scroll to center on initial load
  useEffect(() => {
    if (isAutoScrollEnabled && asks.length > 0 && bids.length > 0) {
      // Small delay to ensure DOM is ready
      const timer = setTimeout(scrollToCenter, 100)
      return () => clearTimeout(timer)
    }
  }, [isAutoScrollEnabled, scrollToCenter])

  // Maintain spread visibility when data changes (even if not auto-centering)
  useEffect(() => {
    if (!scrollContainerRef.current || !spreadRef.current) return
    if (asks.length === 0 || bids.length === 0) return

    // Small delay for DOM update
    const timer = setTimeout(() => {
      const container = scrollContainerRef.current
      const spread = spreadRef.current
      if (!container || !spread) return

      const containerHeight = container.clientHeight
      const spreadTop = spread.offsetTop
      const spreadHeight = spread.clientHeight
      const currentScroll = container.scrollTop

      // Calculate if spread is currently visible
      const spreadVisibleTop = spreadTop - currentScroll
      const spreadVisibleBottom = spreadVisibleTop + spreadHeight

      // If spread is not visible, adjust scroll to make it visible
      if (spreadVisibleTop < 0 || spreadVisibleBottom > containerHeight) {
        // Spread went off screen, bring it back to edge
        const minScroll = Math.max(0, spreadTop + spreadHeight - containerHeight)
        const maxScroll = spreadTop

        if (currentScroll < minScroll) {
          container.scrollTop = minScroll
        } else if (currentScroll > maxScroll) {
          container.scrollTop = maxScroll
        }

        setShowRecenter(true)
      }
    }, 50)

    return () => clearTimeout(timer)
  }, [asks.length, bids.length])

  // Handle scroll with boundary limits to keep spread visible
  const handleScroll = useCallback(() => {
    setIsAutoScrollEnabled(false)

    if (!scrollContainerRef.current || !spreadRef.current) return

    const container = scrollContainerRef.current
    const spread = spreadRef.current
    const containerHeight = container.clientHeight
    const spreadTop = spread.offsetTop
    const spreadHeight = spread.clientHeight
    const currentScroll = container.scrollTop

    // Calculate scroll limits to keep spread visible
    // minScroll: spread bottom touches container bottom (scrolled up to see asks)
    const minScroll = Math.max(0, spreadTop + spreadHeight - containerHeight)
    // maxScroll: spread top touches container top (scrolled down to see bids)
    const maxScroll = spreadTop

    // Clamp scroll position to keep spread visible
    if (currentScroll < minScroll) {
      container.scrollTop = minScroll
    } else if (currentScroll > maxScroll) {
      container.scrollTop = maxScroll
    }

    // Determine sticky state based on position
    const scrollAfterClamp = container.scrollTop
    const spreadVisibleTop = spreadTop - scrollAfterClamp
    const spreadVisibleBottom = spreadVisibleTop + spreadHeight

    if (spreadVisibleTop <= 2) {
      setStickyPosition("top")
    } else if (spreadVisibleBottom >= containerHeight - 2) {
      setStickyPosition("bottom")
    } else {
      setStickyPosition("none")
    }

    // Show recenter if spread is not centered (within 15% tolerance)
    const centerTarget = spreadTop - (containerHeight / 2) + (spreadHeight / 2)
    const tolerance = containerHeight * 0.15
    setShowRecenter(Math.abs(scrollAfterClamp - centerTarget) > tolerance)
  }, [])

  // Re-enable auto scroll when recenter is clicked
  const handleRecenter = useCallback(() => {
    setIsAutoScrollEnabled(true)
    scrollToCenter()
  }, [scrollToCenter])

  // Handle grouping increment/decrement
  const handleGroupingChange = useCallback((direction: "increase" | "decrease") => {
    const currentIndex = GROUPING_OPTIONS.findIndex((opt) => opt.value === grouping)
    if (direction === "increase" && currentIndex < GROUPING_OPTIONS.length - 1) {
      setGrouping(GROUPING_OPTIONS[currentIndex + 1].value)
    } else if (direction === "decrease" && currentIndex > 0) {
      setGrouping(GROUPING_OPTIONS[currentIndex - 1].value)
    }
  }, [grouping])

  // Convert orderbook price (MON terms) to display price based on quoteCurrency
  const convertOrderbookPrice = (priceInMon: number) => {
    if (quoteCurrency === "USD") {
      // Convert MON price to USD: priceInMon * monUsdPrice
      return priceInMon * monUsdPrice
    }
    return priceInMon // Already in MON terms
  }

  // Get display current price based on quoteCurrency
  // currentPrice from backend is always in USD
  const displayCurrentPrice = useMemo(() => {
    if (quoteCurrency === "MON" && monUsdPrice > 0) {
      // Convert USD to MON: currentPrice / monUsdPrice
      return currentPrice / monUsdPrice
    }
    return currentPrice // Already in USD
  }, [currentPrice, monUsdPrice, quoteCurrency])

  // Format functions
  const formatPrice = (price: number) => {
    if (price >= 1) return price.toFixed(4)
    if (price >= 0.01) return price.toFixed(5)
    return price.toFixed(6)
  }

  const formatVolume = (vol: number) => {
    if (vol >= 1000000) return `${(vol / 1000000).toFixed(2)}M`
    if (vol >= 1000) return `${(vol / 1000).toFixed(2)}K`
    return vol.toFixed(2)
  }

  const formatTimeAgo = (timestamp: number) => {
    const seconds = Math.floor((Date.now() - timestamp) / 1000)
    if (seconds < 60) return `${seconds}s`
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
    return `${Math.floor(seconds / 3600)}h`
  }

  if (initialLoading) {
    return (
      <div className="h-full w-full text-sm text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-pulse mb-2">Loading orderbook...</div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-[calc(100vh-200px)] min-h-[350px] md:h-[calc(100vh-400px)] md:min-h-[400px] md:max-h-[600px] w-full text-white flex flex-col">
      {/* Header with tabs */}
      <div className="flex items-center justify-between py-2 border-b border-border/50">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveTab("orderbook")}
            className={cn(
              "text-sm font-medium transition-colors",
              activeTab === "orderbook" ? "text-white" : "text-muted-foreground hover:text-white/80"
            )}
          >
            Orderbook
          </button>
          <button
            onClick={() => setActiveTab("trades")}
            className={cn(
              "text-sm font-medium transition-colors",
              activeTab === "trades" ? "text-white" : "text-muted-foreground hover:text-white/80"
            )}
          >
            Trades
          </button>
        </div>

        {/* Quote currency toggle + Live indicator */}
        <div className="flex items-center gap-2">
          {/* Live indicator */}
          {orderBookSource === "kuru" && (
            <div className="flex items-center gap-1 text-xs text-green-500">
              <Radio className="h-3 w-3 animate-pulse" />
            </div>
          )}

          {/* Quote currency toggle - synced with TradingView chart */}
          <button
            onClick={toggleQuoteCurrency}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-card3 hover:bg-card3/80 transition-colors text-xs font-medium"
            title={`Switch to ${quoteCurrency === "USD" ? "MON" : "USD"} quote (synced with chart)`}
          >
            <span className={quoteCurrency === "USD" ? "text-green-400" : "text-purple-400"}>
              {quoteCurrency}
            </span>
          </button>
        </div>
      </div>

      {activeTab === "orderbook" && (
        <div className="flex-1 flex flex-col overflow-hidden" style={{ minHeight: 0 }}>
          {/* Toolbar: Filter buttons + Grouping + Recenter */}
          <div className="flex items-center justify-between py-1.5 border-b border-border/30">
            {/* View filter buttons */}
            <div className="flex items-center gap-0.5 bg-card3 rounded p-0.5">
              <button
                onClick={() => setViewFilter("all")}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium rounded transition-colors",
                  viewFilter === "all"
                    ? "bg-white/10 text-white"
                    : "text-muted-foreground hover:text-white"
                )}
              >
                All
              </button>
              <button
                onClick={() => setViewFilter("buy")}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium rounded transition-colors",
                  viewFilter === "buy"
                    ? "bg-green-500/20 text-green-400"
                    : "text-muted-foreground hover:text-green-400"
                )}
              >
                Buys
              </button>
              <button
                onClick={() => setViewFilter("sell")}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium rounded transition-colors",
                  viewFilter === "sell"
                    ? "bg-red-500/20 text-red-400"
                    : "text-muted-foreground hover:text-red-400"
                )}
              >
                Sells
              </button>
            </div>

            {/* Grouping selector with +/- buttons */}
            <div className="flex items-center gap-1 bg-card3 rounded px-1">
              <button
                onClick={() => handleGroupingChange("decrease")}
                className="p-1 rounded hover:bg-white/10 transition-colors disabled:opacity-30"
                disabled={grouping === GROUPING_OPTIONS[0].value}
                title="Decrease grouping"
              >
                <Minus className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
              <span className="text-xs font-mono min-w-[50px] text-center">{grouping}</span>
              <button
                onClick={() => handleGroupingChange("increase")}
                className="p-1 rounded hover:bg-white/10 transition-colors disabled:opacity-30"
                disabled={grouping === GROUPING_OPTIONS[GROUPING_OPTIONS.length - 1].value}
                title="Increase grouping"
              >
                <Plus className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </div>
          </div>

          {/* Column headers */}
          <div className="grid grid-cols-3 py-1.5 text-xs text-muted-foreground border-b border-border/30">
            <div>Price ({quoteCurrency})</div>
            <div className="text-right">Size</div>
            <div className="text-right">Total</div>
          </div>

          {/* Unified scrollable orderbook - full height scroll, hidden scrollbar */}
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto overflow-x-hidden relative [&::-webkit-scrollbar]:hidden"
            style={{ minHeight: 0, scrollbarWidth: 'none' }}
            onScroll={handleScroll}
          >
            {/* Asks (sells) - shown when filter is 'all' or 'sell' */}
            {(viewFilter === "all" || viewFilter === "sell") && (
              <div ref={asksContainerRef} className="flex flex-col gap-0.5 py-0.5">
                {asks.map((order, idx) => {
                  const displayPrice = convertOrderbookPrice(order.price)
                  const total = displayPrice * order.volume
                  const volumePercent = (order.volume / maxVolume) * 100

                  return (
                    <div
                      key={`ask-${idx}`}
                      className="grid grid-cols-3 py-1 text-sm relative hover:bg-white/5 cursor-pointer group"
                      onClick={() => handlePriceClick(order.price)}
                      title="Click to set limit price"
                    >
                      {/* Volume bar background */}
                      <div
                        className="absolute right-0 top-0 bottom-0 bg-red-500/10 group-hover:bg-red-500/20 transition-colors"
                        style={{ width: `${volumePercent}%` }}
                      />
                      <div className="text-red-400 relative z-10 font-mono">
                        {formatPrice(displayPrice)}
                      </div>
                      <div className="text-right relative z-10 font-mono text-muted-foreground">
                        {formatVolume(order.volume)}
                      </div>
                      <div className="text-right relative z-10 font-mono text-muted-foreground">
                        {formatVolume(total)}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Spread indicator - stays visible with scroll limits */}
            {viewFilter === "all" && (
              <div
                ref={spreadRef}
                className={cn(
                  "py-2 border-y border-border/50 cursor-default bg-card2 z-10 transition-shadow",
                  // Visual feedback when at scroll limits
                  stickyPosition === "top" && "shadow-[0_4px_12px_rgba(0,0,0,0.3)]",
                  stickyPosition === "bottom" && "shadow-[0_-4px_12px_rgba(0,0,0,0.3)]"
                )}
                title={`Spread: ${formatPrice(convertOrderbookPrice(spread))} (${spreadPercent.toFixed(3)}%)`}
              >
                <div className="flex items-center justify-between">
                  {/* Left: Price info */}
                  <div className="flex items-center gap-2">
                    <span className="text-base font-semibold font-mono">
                      {formatPrice(displayCurrentPrice)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {quoteCurrency === "USD"
                        ? `≈ ${formatPrice(currentPrice / monUsdPrice)} MON`
                        : `≈ $${currentPrice.toFixed(4)}`
                      }
                    </span>
                  </div>

                  {/* Right: Recenter button (only when not centered) */}
                  {showRecenter && (
                    <button
                      onClick={handleRecenter}
                      className="px-2 py-0.5 rounded text-xs text-muted-foreground bg-white/5 hover:bg-white/10 transition-colors"
                      title="Recenter orderbook"
                    >
                      Recenter
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Bids (buys) - shown when filter is 'all' or 'buy' */}
            {(viewFilter === "all" || viewFilter === "buy") && (
              <div className="flex flex-col gap-0.5 py-0.5">
                {bids.map((order, idx) => {
                  const displayPrice = convertOrderbookPrice(order.price)
                  const total = displayPrice * order.volume
                  const volumePercent = (order.volume / maxVolume) * 100

                  return (
                    <div
                      key={`bid-${idx}`}
                      className="grid grid-cols-3 py-1 text-sm relative hover:bg-white/5 cursor-pointer group"
                      onClick={() => handlePriceClick(order.price)}
                      title="Click to set limit price"
                    >
                      {/* Volume bar background */}
                      <div
                        className="absolute right-0 top-0 bottom-0 bg-green-500/10 group-hover:bg-green-500/20 transition-colors"
                        style={{ width: `${volumePercent}%` }}
                      />
                      <div className="text-green-400 relative z-10 font-mono">
                        {formatPrice(displayPrice)}
                      </div>
                      <div className="text-right relative z-10 font-mono text-muted-foreground">
                        {formatVolume(order.volume)}
                      </div>
                      <div className="text-right relative z-10 font-mono text-muted-foreground">
                        {formatVolume(total)}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Buy/Sell percentage bar */}
          <div className="py-2 border-t border-border/50">
            <div className="relative h-5 overflow-hidden">
              {/* Buy side - same color as bid rows */}
              <div
                className="absolute left-0 top-0 bottom-0 bg-green-500/15 transition-all duration-300 flex items-center justify-start pl-2"
                style={{ width: `${buyPercentage}%` }}
              >
                {buyPercentage >= 15 && (
                  <span className="text-xs font-medium text-green-400">
                    {buyPercentage.toFixed(1)}%
                  </span>
                )}
              </div>
              {/* Sell side - same color as ask rows */}
              <div
                className="absolute right-0 top-0 bottom-0 bg-red-500/15 transition-all duration-300 flex items-center justify-end pr-2"
                style={{ width: `${100 - buyPercentage}%` }}
              >
                {(100 - buyPercentage) >= 15 && (
                  <span className="text-xs font-medium text-red-400">
                    {(100 - buyPercentage).toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "trades" && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Column headers */}
          <div className="grid grid-cols-4 py-1.5 text-xs text-muted-foreground border-b border-border/30">
            <div>Price</div>
            <div className="text-right">Size</div>
            <div className="text-right">Value</div>
            <div className="text-right">Time</div>
          </div>

          <div className="flex-1 overflow-y-auto" style={{ minHeight: 0 }}>
            {trades.map((trade, idx) => {
              const prevPrice = trades[idx + 1]?.price
              const isUp = prevPrice !== undefined && trade.price > prevPrice
              const isDown = prevPrice !== undefined && trade.price < prevPrice
              const total = trade.price * trade.volume

              return (
                <div
                  key={idx}
                  className="grid grid-cols-4 py-1 text-sm hover:bg-white/5"
                >
                  <div
                    className={cn(
                      "flex items-center gap-1 font-mono",
                      trade.direction === "buy" ? "text-green-400" : "text-red-400"
                    )}
                  >
                    {isUp && <ArrowUp className="w-3 h-3" />}
                    {isDown && <ArrowDown className="w-3 h-3" />}
                    {formatPrice(trade.price)}
                  </div>
                  <div className="text-right font-mono text-muted-foreground">
                    {formatVolume(trade.volume)}
                  </div>
                  <div className="text-right font-mono text-muted-foreground">
                    ${total.toFixed(2)}
                  </div>
                  <div className="text-right text-muted-foreground" suppressHydrationWarning>
                    {formatTimeAgo(trade.timestamp)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
})

export default LatestTrades
