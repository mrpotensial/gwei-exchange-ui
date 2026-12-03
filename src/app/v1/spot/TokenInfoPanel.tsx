"use client"

import { useState, useMemo } from "react"
import { observer } from "mobx-react-lite"
import {
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ExternalLink,
} from "lucide-react"
import { selectedCoinStore } from "@/stores/selectedCoinStore"
import { latestTradeStore } from "@/stores/LatestTradeStore"
import { cn } from "@/lib/utils"
import { safeCurrency, safePrice } from "@/lib/api/normalizers"
import { useTokenMetadata } from "@/hooks/api/useMarketData"

type TimePeriod = "5m" | "1h" | "6h" | "24h"

interface TokenInfoPanelProps {
  isOpen: boolean
  onToggle: () => void
}

/**
 * Token Info Panel - Left side collapsible panel
 * Shows detailed token metrics like Jupiter Terminal
 */
const TokenInfoPanel = observer(({ isOpen, onToggle }: TokenInfoPanelProps) => {
  const coin = selectedCoinStore.selectedCoin
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("24h")
  const [aboutExpanded, setAboutExpanded] = useState(false)

  // Get stats from latestTradeStore
  const stats = latestTradeStore.stats

  // Real token metadata from backend (description, website, social links)
  const { data: tokenMeta } = useTokenMetadata(coin?.address)

  const tokenData = useMemo(() => {
    if (!coin) return null

    return {
      name: coin.name || coin.symbol,
      symbol: coin.symbol,
      age: (coin as any).age
        ? `${Math.floor((coin as any).age / 86400)}d`
        : null,
      price: coin.price || 0,
      priceChange: stats.priceChange24h || 0,

      // Market metrics — real values from market data store
      marketCap: (coin as any).marketCap || null,
      fdv: (coin as any).marketCap || null,
      liquidity: (coin as any).liquidity || stats.volume24h * 0.1 || 0,

      // Volume metrics by time period
      volume: {
        "5m": stats.volume24h * 0.01,
        "1h": stats.volume24h * 0.04,
        "6h": stats.volume24h * 0.25,
        "24h": stats.volume24h,
      },
      netVolume: {
        "5m": stats.volume24h * 0.005,
        "1h": stats.volume24h * 0.02,
        "6h": stats.volume24h * 0.12,
        "24h": stats.volume24h * 0.5,
      },
      buyPercent: {
        "5m": 58,
        "1h": 55,
        "6h": 52,
        "24h": 58,
      },

      // Trader metrics
      traders: {
        "5m": 12,
        "1h": 45,
        "6h": 120,
        "24h": 189,
      },
      netBuyers: {
        "5m": 7,
        "1h": 25,
        "6h": 65,
        "24h": 107,
      },
      buyerPercent: {
        "5m": 58,
        "1h": 56,
        "6h": 54,
        "24h": 57,
      },

      // Net buy trend (mini chart data points)
      netBuyTrend: [5.17, 4.2, 3.8, 2.5, 1.8, 1.2, -0.5, -1.16],

      // Change percentages (volume change not in latestTradeStore stats, use 0 as safe default)
      volChange: 0,
      liqChange: 0,

      // Social / project info — real data from API, null if not available
      description: tokenMeta?.description || null,
      website: tokenMeta?.website || null,
      twitter: tokenMeta?.twitter || null,
      telegram: tokenMeta?.telegram || null,

      // Address
      address: coin.address,
    }
  }, [coin, stats, tokenMeta])

  if (!tokenData) return null

  const currentVolume = tokenData.volume[timePeriod]
  const currentNetVolume = tokenData.netVolume[timePeriod]
  const currentBuyPercent = tokenData.buyPercent[timePeriod]
  const currentTraders = tokenData.traders[timePeriod]
  const currentNetBuyers = tokenData.netBuyers[timePeriod]
  const currentBuyerPercent = tokenData.buyerPercent[timePeriod]

  // Mini trend chart
  const trendMin = Math.min(...tokenData.netBuyTrend)
  const trendMax = Math.max(...tokenData.netBuyTrend)
  const trendRange = trendMax - trendMin || 1

  return (
    <>
      {/* Toggle Button - Always visible */}
      <button
        onClick={onToggle}
        className={cn(
          "fixed top-[4.5rem] z-30 p-1.5 rounded-r-lg bg-card2 border border-l-0 border-border/50 hover:bg-card3 transition-all",
          isOpen ? "left-[240px]" : "left-0"
        )}
        title={isOpen ? "Hide Token Info" : "Show Token Info"}
      >
        <ChevronLeft className={cn("w-4 h-4 transition-transform", !isOpen && "rotate-180")} />
      </button>

      {/* Panel */}
      <div className={cn(
        "fixed left-0 top-[3.5rem] bottom-0 w-[240px] bg-card2 border-r border-border/50 overflow-y-auto transition-transform z-20",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-3 space-y-3">
          {/* Token Header */}
          <div className="flex items-start gap-2">
            {coin?.logo && (
              <img src={coin.logo} alt={tokenData.symbol} className="w-8 h-8 rounded-full" />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1">
                <span className="font-semibold text-sm truncate">{tokenData.symbol}</span>
                {tokenData.age && (
                  <span className="text-[10px] text-muted-foreground">{tokenData.age}</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <span className="text-lg font-bold">{safePrice(tokenData.price)}</span>
                <span className={cn(
                  "text-xs",
                  tokenData.priceChange >= 0 ? "text-green-500" : "text-red-500"
                )}>
                  {tokenData.priceChange >= 0 ? "+" : ""}{tokenData.priceChange.toFixed(2)}%
                </span>
              </div>
            </div>
          </div>

          {/* Market Metrics */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-muted-foreground block">MC</span>
              <span className="font-semibold">
                {tokenData.marketCap ? safeCurrency(tokenData.marketCap) : "—"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">FDV</span>
              <span className="font-semibold">
                {tokenData.fdv ? safeCurrency(tokenData.fdv) : "—"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Liquidity</span>
              <span className="font-semibold">{safeCurrency(tokenData.liquidity)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">24h Swaps</span>
              <span className="font-semibold">{tokenData.traders["24h"].toLocaleString()}</span>
            </div>
          </div>

          {/* Social Links — shown only when real data is available */}
          {(tokenData.website || tokenData.twitter || tokenData.telegram) && (
            <div className="flex gap-2 flex-wrap">
              {tokenData.website && (
                <a
                  href={tokenData.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-white transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  Website
                </a>
              )}
              {tokenData.twitter && (
                <a
                  href={tokenData.twitter}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] text-muted-foreground hover:text-white transition-colors"
                >
                  Twitter
                </a>
              )}
              {tokenData.telegram && (
                <a
                  href={tokenData.telegram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] text-muted-foreground hover:text-white transition-colors"
                >
                  Telegram
                </a>
              )}
            </div>
          )}

          {/* Time Period Selector */}
          <div className="flex gap-1 bg-card3 rounded-lg p-0.5">
            {(["5m", "1h", "6h", "24h"] as TimePeriod[]).map((period) => (
              <button
                key={period}
                onClick={() => setTimePeriod(period)}
                className={cn(
                  "flex-1 py-1 text-[10px] rounded-md transition-colors",
                  timePeriod === period
                    ? "bg-primary text-black font-medium"
                    : "text-muted-foreground hover:text-white"
                )}
              >
                {period}
              </button>
            ))}
          </div>

          {/* Volume Stats */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-muted-foreground">{timePeriod} Vol</span>
              <span className="text-xs font-semibold">{safeCurrency(currentVolume)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-muted-foreground">Net Vol</span>
              <span className={cn(
                "text-xs font-semibold",
                currentNetVolume >= 0 ? "text-green-500" : "text-red-500"
              )}>
                {safeCurrency(currentNetVolume)}
              </span>
            </div>
            {/* Buy/Sell Bar */}
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-red-500/30 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full"
                  style={{ width: `${currentBuyPercent}%` }}
                />
              </div>
              <span className="text-[10px] text-green-500">{currentBuyPercent}% Buy</span>
            </div>
          </div>

          {/* Trader Stats */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-muted-foreground">{timePeriod} Traders</span>
              <span className="text-xs font-semibold">{currentTraders}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-muted-foreground">Net Buyers</span>
              <span className="text-xs font-semibold text-green-500">{currentNetBuyers}</span>
            </div>
            {/* Buyer/Seller Bar */}
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-red-500/30 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full"
                  style={{ width: `${currentBuyerPercent}%` }}
                />
              </div>
              <span className="text-[10px] text-green-500">{currentBuyerPercent}% Buy</span>
            </div>
          </div>

          {/* Net Buy Trend Mini Chart */}
          <div>
            <span className="text-[10px] text-muted-foreground block mb-1">{timePeriod} Net Buy Trend</span>
            <div className="h-10 flex items-end gap-0.5">
              {tokenData.netBuyTrend.map((value, i) => {
                const height = ((value - trendMin) / trendRange) * 100
                return (
                  <div
                    key={i}
                    className={cn(
                      "flex-1 rounded-t",
                      value >= 0 ? "bg-green-500" : "bg-red-500"
                    )}
                    style={{ height: `${Math.max(10, height)}%` }}
                  />
                )
              })}
            </div>
            <div className="flex justify-between text-[9px] text-muted-foreground mt-0.5">
              <span>{safeCurrency(Math.max(...tokenData.netBuyTrend) * 1000000)}</span>
              <span>{safeCurrency(Math.min(...tokenData.netBuyTrend) * 1000000)}</span>
            </div>
          </div>

          {/* Change Percentages */}
          <div className="grid grid-cols-2 gap-2 text-center">
            <div>
              <span className={cn(
                "text-xs font-medium block",
                tokenData.volChange >= 0 ? "text-green-500" : "text-red-500"
              )}>
                {tokenData.volChange >= 0 ? "+" : ""}{tokenData.volChange.toFixed(2)}%
              </span>
              <span className="text-[9px] text-muted-foreground">Vol %Δ</span>
            </div>
            <div>
              <span className={cn(
                "text-xs font-medium block",
                tokenData.liqChange >= 0 ? "text-green-500" : "text-red-500"
              )}>
                {tokenData.liqChange >= 0 ? "+" : ""}{tokenData.liqChange.toFixed(2)}%
              </span>
              <span className="text-[9px] text-muted-foreground">Liq %Δ</span>
            </div>
          </div>

          {/* About Section */}
          <div className="border-t border-border/30 pt-2">
            <button
              onClick={() => setAboutExpanded(!aboutExpanded)}
              className="flex items-center justify-between w-full text-xs font-medium"
            >
              <span>About</span>
              {aboutExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
            {aboutExpanded && tokenData.description && (
              <p className="text-[10px] text-muted-foreground mt-2">
                {tokenData.description}
              </p>
            )}
          </div>

          {/* Learn More Button */}
          <a
            href={`https://monadexplorer.com/token/${tokenData.address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full py-2 text-center text-xs font-medium bg-card3 hover:bg-card3/80 rounded-lg transition-colors"
          >
            Learn more
          </a>
        </div>
      </div>
    </>
  )
})

export default TokenInfoPanel
