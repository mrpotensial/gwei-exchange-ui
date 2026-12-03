"use client"

import { useState, useMemo, useEffect } from "react"
import { observer } from "mobx-react-lite"
import {
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  LineChart,
  PieChart,
  Info,
  Percent,
  BarChart3,
  ExternalLink
} from "lucide-react"
import { useWallets } from "@/providers/wallet-provider"
import { useTokenBalances } from "@/hooks/api/useTokenBalances"
import networkStore from "@/stores/networkStore"
import { Address } from "viem"
import { cn } from "@/lib/utils"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from "recharts"

// View types for the carousel
type ViewType = "yield" | "chart" | "breakdown"

// Token colors for the distribution bar
const TOKEN_COLORS: Record<string, string> = {
  MON: "#7C3AED",
  WMON: "#8B5CF6",
  USDC: "#2775CA",
  USDT: "#26A17B",
  USDT0: "#26A17B",
  WETH: "#627EEA",
  WBTC: "#F7931A",
  YAKI: "#FF6B6B",
  CHOG: "#4ECDC4",
  DAK: "#FFE66D",
  shMON: "#A78BFA",
  gMON: "#34D399",
}

const DEFAULT_COLOR = "#6B7280"

// Time periods for chart
type TimePeriod = "24h" | "1W" | "1M" | "3M" | "1Y"

interface DistributionItem {
  symbol?: string
  name: string
  value?: number
  percentage: number
  color: string
}

// Custom tooltip for chart
const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-lg border border-gray-800 bg-black/90 p-3">
        <p className="mb-1 text-xs text-gray-400">{label}</p>
        <p className="font-medium text-white">
          ${payload[0].value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </p>
      </div>
    )
  }
  return null
}

const PortfolioInsights = observer(() => {
  const [activeView, setActiveView] = useState<ViewType>("yield")
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("1Y")
  const { state } = useWallets()
  const { selectedAccount } = state
  const currentNetwork = networkStore.currentNetwork

  // Fetch real balances
  const { data: balanceData, isLoading } = useTokenBalances({
    address: selectedAccount?.address as Address | undefined,
    network: currentNetwork,
  })

  // Calculate token distribution for breakdown
  const tokenDistribution = useMemo<DistributionItem[]>(() => {
    if (!balanceData?.balances || balanceData.totalUsdValue === 0) return []

    return balanceData.balances
      .filter(b => b.usdValue > 0)
      .map(b => ({
        symbol: b.symbol,
        name: b.name,
        value: b.usdValue,
        percentage: (b.usdValue / balanceData.totalUsdValue) * 100,
        color: TOKEN_COLORS[b.symbol] || DEFAULT_COLOR,
      }))
      .sort((a, b) => b.percentage - a.percentage)
  }, [balanceData])

  // Mock chart data - TODO: Replace with real historical data
  // Use state + effect to avoid hydration mismatch (Date.now() and Math.random() differ on server/client)
  const [chartData, setChartData] = useState<Array<{ date: string; value: number }>>([])

  useEffect(() => {
    const now = new Date()
    const data: Array<{ date: string; value: number }> = []
    const days = timePeriod === "24h" ? 1 : timePeriod === "1W" ? 7 : timePeriod === "1M" ? 30 : timePeriod === "3M" ? 90 : 365
    const baseValue = balanceData?.totalUsdValue || 0

    for (let i = days; i >= 0; i--) {
      const date = new Date(now)
      date.setDate(date.getDate() - i)
      const variation = (Math.random() - 0.5) * 0.1 * baseValue
      data.push({
        date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        value: Math.max(0, baseValue + variation)
      })
    }
    setChartData(data)
  }, [timePeriod, balanceData?.totalUsdValue])

  // Mock yield data - TODO: Replace with real yield from DeFi protocols
  const yieldData = {
    yearlyApr: 0,
    yearlyAprPercent: 0,
    platforms: 0,
  }

  const totalTokens = tokenDistribution.length

  // Navigate between views
  const navigateView = (direction: "prev" | "next") => {
    const views: ViewType[] = ["yield", "chart", "breakdown"]
    const currentIndex = views.indexOf(activeView)
    if (direction === "prev") {
      setActiveView(views[(currentIndex - 1 + views.length) % views.length])
    } else {
      setActiveView(views[(currentIndex + 1) % views.length])
    }
  }

  const getViewIcon = (view: ViewType) => {
    switch (view) {
      case "yield": return <Percent className="h-4 w-4" />
      case "chart": return <LineChart className="h-4 w-4" />
      case "breakdown": return <PieChart className="h-4 w-4" />
    }
  }

  const getViewLabel = (view: ViewType) => {
    switch (view) {
      case "yield": return "Yield"
      case "chart": return "Chart"
      case "breakdown": return "Breakdown"
    }
  }

  return (
    <div className="rounded-xl border border-border/50 bg-card2 p-4 sm:p-5 h-full flex flex-col min-h-[280px]">
      {/* Header with navigation - 2 rows on mobile, 1 row on desktop */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-0 mb-4">
        {/* Row 1: View selector */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigateView("prev")}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors text-muted-foreground"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {/* View selector pills */}
          <div className="flex items-center gap-1">
            {(["yield", "chart", "breakdown"] as ViewType[]).map((view) => (
              <button
                key={view}
                onClick={() => setActiveView(view)}
                className={cn(
                  "flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-full text-xs sm:text-sm transition-colors",
                  activeView === view
                    ? "bg-white/10 text-white"
                    : "text-muted-foreground hover:text-white"
                )}
              >
                {getViewIcon(view)}
                {activeView === view && <span>{getViewLabel(view)}</span>}
              </button>
            ))}
          </div>

          <button
            onClick={() => navigateView("next")}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors text-muted-foreground"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Row 2 (mobile) / Right side (desktop): Time period selector */}
        {(activeView === "chart" || activeView === "yield") && (
          <div className="flex items-center gap-1 bg-card3 rounded-lg p-1 self-start sm:self-auto">
            {(activeView === "yield" ? ["24h", "1M", "1Y"] : ["1W", "1M", "3M"]).map((period) => (
              <button
                key={period}
                onClick={() => setTimePeriod(period as TimePeriod)}
                className={cn(
                  "px-2 sm:px-2.5 py-1 text-xs rounded-md transition-colors",
                  timePeriod === period
                    ? "bg-green-500 text-black font-medium"
                    : "text-muted-foreground hover:text-white"
                )}
              >
                {period}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Content based on active view */}
      <div className="flex-1">
        {/* Yield Estimate View */}
        {activeView === "yield" && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                <span>Yearly APR</span>
                <TrendingUp className="h-3 w-3" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-green-500">
                  ${yieldData.yearlyApr.toFixed(2)}
                </span>
                <span className="text-lg text-muted-foreground">
                  {yieldData.yearlyAprPercent.toFixed(2)}%
                </span>
              </div>
            </div>

            <button className="flex items-center gap-2 text-sm text-muted-foreground hover:text-white transition-colors">
              <div className="p-1 rounded bg-white/5">
                <BarChart3 className="h-3 w-3" />
              </div>
              <span>View all</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-xs">{yieldData.platforms} platforms</span>
            </button>

            <p className="text-sm text-muted-foreground">
              No yield detected.
            </p>
          </div>
        )}

        {/* Chart View */}
        {activeView === "chart" && (
          <div className="h-full min-h-[180px]">
            {balanceData?.totalUsdValue && balanceData.totalUsdValue > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: '#6b7280' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    hide
                    domain={['dataMin - 10', 'dataMax + 10']}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#22c55e"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorValue)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex flex-col items-center justify-center h-full">
                <div className="mb-3 p-3 rounded-full bg-white/5">
                  <LineChart className="h-5 w-5 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground text-center">
                  No chart data available.<br/>
                  Start trading to see your portfolio history.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Breakdown View */}
        {activeView === "breakdown" && (
          <>
            {tokenDistribution.length > 0 ? (
              <>
                {/* Distribution Bar */}
                <div className="flex h-3 rounded-full overflow-hidden mb-3">
                  {tokenDistribution.map((item) => (
                    <div
                      key={item.symbol || item.name}
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${item.percentage}%`,
                        backgroundColor: item.color,
                      }}
                      title={`${item.symbol || item.name}: ${item.percentage.toFixed(1)}%`}
                    />
                  ))}
                </div>

                {/* Token count */}
                <p className="text-xs text-muted-foreground mb-3">
                  {totalTokens} token{totalTokens !== 1 ? "s" : ""} detected
                </p>

                {/* Token List */}
                <div className="space-y-1.5 max-h-[120px] overflow-y-auto">
                  {tokenDistribution.slice(0, 5).map((item) => (
                    <div
                      key={item.symbol || item.name}
                      className="flex items-center justify-between p-1.5 rounded-lg hover:bg-white/5 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-sm">{item.symbol || item.name}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-medium">
                          {item.percentage.toFixed(1)}%
                        </span>
                        {item.value && (
                          <span className="text-xs text-muted-foreground ml-2">
                            ${item.value.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-full py-4">
                <div className="mb-3 p-3 rounded-full bg-white/5">
                  <Info className="h-5 w-5 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground text-center">
                  No tokens detected.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
})

export default PortfolioInsights
