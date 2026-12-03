"use client"

import React, { useEffect, useState, useCallback } from "react"
import { AlertTriangle, Calendar, TrendingDown, TrendingUp, Loader2 } from "lucide-react"
import dynamic from "next/dynamic"
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Skeleton } from "@/components/ui/skeleton"

// Lazy load heavy chart component
const LendingInterestRateChart = dynamic(() => import("./LendingInterestRateChart"), {
  loading: () => <Skeleton className="h-[300px] w-full" />,
  ssr: false
})

// Define types
interface ChartData {
  time: string
  lendValue: number
  borrowValue: number
}

// API response types
interface HistoricalRateData {
  timestamp: number
  supplyAPY: number
  borrowAPY: number
  utilization: number
}

// Time range to API period mapping
const timeRangeToPeriod: Record<string, string> = {
  "1D": "24h",
  "1W": "7d",
  "1M": "30d",
  "1Y": "all",
}

interface LendingSectionProps {
  reserveSize: number
  utilization: string
  interestCountdown: string
  lendAvailable: number
  lendTotal: number
  lendLimit: number
  lendAPY: string
  borrowAvailable: number
  borrowTotal: number
  borrowLimit: number
  borrowAPY: string
  symbol?: string
  utilizationPercent?: number
  refreshKey?: number
}

const LendingSection: React.FC<LendingSectionProps> = ({
  reserveSize,
  utilization,
  interestCountdown,
  lendAvailable,
  lendTotal,
  lendLimit,
  lendAPY,
  borrowAvailable,
  borrowTotal,
  borrowLimit,
  borrowAPY,
  symbol,
  utilizationPercent = 0,
  refreshKey,
}) => {
  const [timeRange, setTimeRange] = useState<"1D" | "1W" | "1M" | "1Y">("1D")
  const [chartData, setChartData] = useState<ChartData[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [hasHistoricalData, setHasHistoricalData] = useState(false)
  const [ratePending, setRatePending] = useState(false)
  const [activeLines, setActiveLines] = useState({
    lendValue: true,
    borrowValue: true,
  })

  // Format timestamp to human-readable time
  const formatTimestamp = useCallback((timestamp: number, range: string): string => {
    const date = new Date(timestamp * 1000)
    switch (range) {
      case "1D":
        return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
      case "1W":
        return date.toLocaleDateString("en-US", { weekday: "short" })
      case "1M":
        return date.toLocaleDateString("en-US", { day: "numeric" })
      case "1Y":
        return date.toLocaleDateString("en-US", { month: "short" })
      default:
        return date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    }
  }, [])

  // Generate placeholder data when no historical data is available
  const generatePlaceholderData = useCallback(() => {
    // Parse current APY values
    const currentLendAPY = parseFloat(lendAPY?.replace("%", "") || "0") / 100
    const currentBorrowAPY = parseFloat(borrowAPY?.replace("%", "") || "0") / 100

    let data: ChartData[] = []

    // Flat lines at current APY — no random noise to avoid misleading users
    switch (timeRange) {
      case "1D":
        data = Array.from({ length: 24 }, (_, i) => ({
          time: `${i}:00`,
          lendValue: currentLendAPY,
          borrowValue: currentBorrowAPY,
        }))
        break
      case "1W":
        data = Array.from({ length: 7 }, (_, i) => ({
          time: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i],
          lendValue: currentLendAPY,
          borrowValue: currentBorrowAPY,
        }))
        break
      case "1M":
        data = Array.from({ length: 30 }, (_, i) => ({
          time: i % 5 === 0 ? `${i + 1}` : "",
          lendValue: currentLendAPY,
          borrowValue: currentBorrowAPY,
        }))
        break
      case "1Y":
        data = Array.from({ length: 12 }, (_, i) => ({
          time: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i],
          lendValue: currentLendAPY,
          borrowValue: currentBorrowAPY,
        }))
        break
    }

    setChartData(data)
  }, [timeRange, lendAPY, borrowAPY])

  // Fetch historical rate data from API
  const fetchHistoricalRates = useCallback(async () => {
    if (!symbol) return

    setIsLoading(true)
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://api.gwei.exchange"
      const period = timeRangeToPeriod[timeRange]
      const response = await fetch(
        `${apiUrl}/api/lending/markets/${symbol}/rates?period=${period}&limit=100`
      )
      const result = await response.json()

      if (result.success && result.data?.chartData?.length > 0) {
        const historicalData: HistoricalRateData[] = result.data.chartData
        setHasHistoricalData(true)

        // Transform API data to chart format
        const transformedData: ChartData[] = historicalData.map((item) => ({
          time: formatTimestamp(item.timestamp, timeRange),
          lendValue: item.supplyAPY / 100, // Convert from percentage to decimal
          borrowValue: item.borrowAPY / 100,
        }))

        setChartData(transformedData)
      } else {
        // No historical data available, generate placeholder
        setHasHistoricalData(false)
        generatePlaceholderData()
      }
    } catch (error) {
      console.error("Error fetching historical rates:", error)
      setHasHistoricalData(false)
      generatePlaceholderData()
    } finally {
      setIsLoading(false)
    }
  }, [symbol, timeRange, formatTimestamp, generatePlaceholderData])

  // Fetch data when symbol or time range changes
  useEffect(() => {
    fetchHistoricalRates()
  }, [fetchHistoricalRates])

  // Re-fetch when refreshKey changes (after user transaction)
  useEffect(() => {
    if (refreshKey && refreshKey > 0) {
      setRatePending(true)
      // Delay fetch slightly — rates may take up to 5 min to update on-chain
      const timer = setTimeout(() => {
        fetchHistoricalRates()
        // Clear pending indicator after 5 minutes (indexer snapshot interval)
        setTimeout(() => setRatePending(false), 5 * 60 * 1000)
      }, 3000)
      return () => clearTimeout(timer)
    }
  }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Custom tooltip component
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="rounded-lg border border-gray-800 bg-black/90 p-3">
          <p className="mb-1 text-xs text-gray-400">
            {payload[0].payload.time}
          </p>
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center gap-2 text-sm">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <span className="text-gray-300">
                {entry.name === "lendValue" ? "Lend" : "Borrow"}:
              </span>
              <span className="font-medium text-white">
                {(entry.value * 100).toFixed(2)}%
              </span>
            </div>
          ))}
        </div>
      )
    }
    return null
  }

  // Calculate Y-axis domain based on data
  const yAxisDomain = React.useMemo(() => {
    if (chartData.length === 0) return [0, 0.04]
    const allValues = chartData.flatMap((d) => [d.lendValue, d.borrowValue])
    const min = Math.min(...allValues)
    const max = Math.max(...allValues)
    const padding = (max - min) * 0.1 || 0.005
    return [Math.max(0, min - padding), max + padding]
  }, [chartData])

  // Render chart component
  const renderLendBorrowChart = () => (
    <div className="w-full">
      {/* Data source indicator */}
      {!hasHistoricalData && chartData.length > 0 && (
        <div className="mb-2 flex items-center justify-center gap-1 text-xs text-yellow-500/80">
          <AlertTriangle className="h-3 w-3" />
          No historical data yet — showing current rates as reference
        </div>
      )}

      <div className="h-48 sm:h-64 md:h-72">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
            >
              <XAxis
                dataKey="time"
                tick={{ fontSize: 10, fill: "#9CA3AF" }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                domain={yAxisDomain}
                tickFormatter={(tick: number) => `${(tick * 100).toFixed(2)}%`}
                tick={{ fontSize: 10, fill: "#9CA3AF" }}
                axisLine={false}
                tickLine={false}
                width={50}
              />
              <Tooltip content={<CustomTooltip />} />

              {/* Lending Line */}
              {activeLines.lendValue && (
                <Line
                  type="monotone"
                  dataKey="lendValue"
                  dot={false}
                  stroke="#10B981"
                  strokeWidth={2}
                  activeDot={{ r: 4 }}
                  animationDuration={300}
                />
              )}

              {/* Borrowing Line */}
              {activeLines.borrowValue && (
                <Line
                  type="monotone"
                  dataKey="borrowValue"
                  dot={false}
                  stroke="#EF4444"
                  strokeWidth={2}
                  activeDot={{ r: 4 }}
                  animationDuration={300}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Rate pending indicator after transaction */}
      {ratePending && (
        <div className="mt-2 flex items-center justify-center gap-1 text-xs text-yellow-500/80">
          <Loader2 className="h-3 w-3 animate-spin" />
          Rate update pending — new rates reflect within ~5 minutes
        </div>
      )}

      {/* Chart Legend with Checkboxes */}
      <div className="mt-4 flex flex-wrap justify-center gap-4 px-2">
        <label className="flex cursor-pointer items-center gap-2">
          <Checkbox
            checked={activeLines.lendValue}
            onCheckedChange={(checked) =>
              setActiveLines((prev) => ({
                ...prev,
                lendValue: Boolean(checked),
              }))
            }
            className="data-[state=checked]:border-green-500 data-[state=checked]:bg-green-500"
          />
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-green-500" />
            <span
              className={`text-sm ${
                activeLines.lendValue
                  ? "text-green-500"
                  : "text-muted-foreground"
              }`}
            >
              Supply APY
            </span>
          </div>
        </label>

        <label className="flex cursor-pointer items-center gap-2">
          <Checkbox
            checked={activeLines.borrowValue}
            onCheckedChange={(checked) =>
              setActiveLines((prev) => ({
                ...prev,
                borrowValue: Boolean(checked),
              }))
            }
            className="data-[state=checked]:border-red-500 data-[state=checked]:bg-red-500"
          />
          <div className="flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-red-500" />
            <span
              className={`text-sm ${
                activeLines.borrowValue
                  ? "text-red-500"
                  : "text-muted-foreground"
              }`}
            >
              Borrow APY
            </span>
          </div>
        </label>
      </div>
    </div>
  )

  return (
    <div className="w-full space-y-4">
      <Tabs defaultValue="lend-info" className="w-full">
        {/* Tabs Header */}
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center ">
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger
              value="lend-info"
              className="flex-1 px-3 py-1.5 text-xs sm:flex-initial sm:px-4 sm:py-2 sm:text-sm"
            >
              Lend & Borrow Info
            </TabsTrigger>
            <TabsTrigger
              value="models"
              className="flex-1 px-3 py-1.5 text-xs sm:flex-initial sm:px-4 sm:py-2 sm:text-sm"
            >
              Interest Models
            </TabsTrigger>
          </TabsList>

          {/* Time Range Selector */}
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Calendar className="hidden h-4 w-4 text-muted-foreground sm:block" />
            <div className="flex w-full gap-1 rounded-lg p-1 sm:w-auto">
              {(["1D", "1W", "1M", "1Y"] as const).map((range) => (
                <Button
                  key={range}
                  variant={timeRange === range ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setTimeRange(range)}
                  className={`flex-1 px-2 py-1 text-xs sm:flex-initial sm:px-3 sm:text-sm ${
                    timeRange === range
                      ? "bg-card3 text-foreground shadow-sm"
                      : "hover:text-white"
                  }`}
                >
                  {range}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Lend & Borrow Info Tab */}
        <TabsContent value="lend-info" className="space-y-4">
          {/* Chart Section */}
          <Card className="p-3 sm:p-4">{renderLendBorrowChart()}</Card>
        </TabsContent>

        {/* Models Tab */}
        <TabsContent value="models" className="space-y-4">
          <Card className="p-3 sm:p-4">
            <LendingInterestRateChart
              symbol={symbol}
              currentUtilization={utilizationPercent}
            />
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default LendingSection
