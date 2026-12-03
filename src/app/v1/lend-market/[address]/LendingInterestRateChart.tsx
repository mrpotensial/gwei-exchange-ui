"use client"

import { useState, useEffect, useMemo } from "react"
import { TrendingDown, TrendingUp, Loader2 } from "lucide-react"
import {
  Label,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Checkbox } from "@/components/ui/checkbox"

interface InterestRateChartProps {
  symbol?: string
  currentUtilization?: number
}

interface InterestModelData {
  utilizationPoints: number[]
  supplyRates: number[]
  borrowRates: number[]
  currentUtilization: number
  currentSupplyRate: number
  currentBorrowRate: number
  optimalUtilization: number
  parameters: {
    optimalUtilization: number
    baseVariableRate: number
    variableSlope1: number
    variableSlope2: number
  }
}

// Custom tooltip component
const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-lg border border-gray-800 bg-black/90 p-3">
        <p className="mb-1 text-xs text-gray-400">
          Utilization: {label}%
        </p>
        {payload.map((entry: any, index: number) => (
          <div key={index} className="flex items-center gap-2 text-sm">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: entry.color }}
            />
            <span className="text-gray-300">
              {entry.name}:
            </span>
            <span className="font-medium text-white">
              {entry.value.toFixed(2)}%
            </span>
          </div>
        ))}
      </div>
    )
  }
  return null
}

export default function LendingInterestRateChart({
  symbol,
  currentUtilization = 0,
}: InterestRateChartProps) {
  const [activeLines, setActiveLines] = useState({
    borrowAPY: true,
    lendAPY: true,
  })
  const [interestModel, setInterestModel] = useState<InterestModelData | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Fetch interest model data from API
  useEffect(() => {
    const fetchInterestModel = async () => {
      setIsLoading(true)
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://api.gwei.exchange"
        const url = symbol
          ? `${apiUrl}/api/lending/interest-model?symbol=${symbol}`
          : `${apiUrl}/api/lending/interest-model`

        const response = await fetch(url)
        const result = await response.json()

        if (result.success && result.data) {
          setInterestModel(result.data)
        }
      } catch (error) {
        console.error("Error fetching interest model:", error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchInterestModel()
  }, [symbol])

  // Generate chart data from API response or use defaults
  const chartData = useMemo(() => {
    if (interestModel) {
      return interestModel.utilizationPoints.map((util, index) => ({
        utilization: util,
        borrowAPY: interestModel.borrowRates[index],
        lendAPY: interestModel.supplyRates[index],
      }))
    }

    // Default kinked interest rate model if API fails
    const data: { utilization: number; borrowAPY: number; lendAPY: number }[] = []
    const optimalUtil = 80
    const baseRate = 0
    const slope1 = 4
    const slope2 = 75

    for (let i = 0; i <= 100; i += 5) {
      let borrowAPY: number
      if (i <= optimalUtil) {
        borrowAPY = baseRate + (i / optimalUtil) * slope1
      } else {
        const excessUtil = (i - optimalUtil) / (100 - optimalUtil)
        borrowAPY = baseRate + slope1 + excessUtil * slope2
      }

      const reserveFactor = 0.1
      const lendAPY = borrowAPY * (i / 100) * (1 - reserveFactor)

      data.push({
        utilization: i,
        borrowAPY: parseFloat(borrowAPY.toFixed(2)),
        lendAPY: parseFloat(lendAPY.toFixed(2)),
      })
    }

    return data
  }, [interestModel])

  // Get utilization points for reference lines
  const utilizationPoints = useMemo(() => ({
    current: currentUtilization || interestModel?.currentUtilization || 0,
    optimal: interestModel?.optimalUtilization || 80,
  }), [currentUtilization, interestModel])

  if (isLoading) {
    return (
      <div className="flex h-72 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="w-full">
      <div className="h-48 sm:h-64 md:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
          >
            <XAxis
              dataKey="utilization"
              type="number"
              domain={[0, 100]}
              tickCount={11}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "#9CA3AF" }}
              tickFormatter={(tick: number) => `${tick}%`}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "#9CA3AF" }}
              tickFormatter={(tick: number) => `${tick.toFixed(0)}%`}
              width={45}
            />
            <Tooltip content={<CustomTooltip />} />

            {/* Borrow APY line */}
            {activeLines.borrowAPY && (
              <Line
                type="monotone"
                dataKey="borrowAPY"
                stroke="#EF4444"
                strokeWidth={2}
                dot={false}
                name="Borrow APY"
                activeDot={{ r: 4 }}
                animationDuration={300}
              />
            )}

            {/* Lend APY line */}
            {activeLines.lendAPY && (
              <Line
                type="monotone"
                dataKey="lendAPY"
                stroke="#10B981"
                strokeWidth={2}
                dot={false}
                name="Supply APY"
                activeDot={{ r: 4 }}
                animationDuration={300}
              />
            )}

            {/* Current utilization line */}
            {utilizationPoints.current > 0 && (
              <ReferenceLine
                x={utilizationPoints.current}
                stroke="#10B981"
                strokeDasharray="4 2"
                strokeOpacity={0.7}
              >
                <Label
                  value={`Current ${utilizationPoints.current.toFixed(1)}%`}
                  position="top"
                  fontSize={10}
                  fill="#10B981"
                />
              </ReferenceLine>
            )}

            {/* Optimal utilization line */}
            <ReferenceLine
              x={utilizationPoints.optimal}
              stroke="#FACC15"
              strokeDasharray="4 2"
              strokeOpacity={0.5}
            >
              <Label
                value={`Optimal ${utilizationPoints.optimal}%`}
                position="top"
                fontSize={10}
                fill="#FACC15"
              />
            </ReferenceLine>
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Chart Legend with Checkboxes */}
      <div className="mt-4 flex flex-wrap justify-center gap-4 px-2">
        <label className="flex cursor-pointer items-center gap-2">
          <Checkbox
            checked={activeLines.lendAPY}
            onCheckedChange={(checked) =>
              setActiveLines((prev) => ({
                ...prev,
                lendAPY: Boolean(checked),
              }))
            }
            className="data-[state=checked]:border-green-500 data-[state=checked]:bg-green-500"
          />
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-green-500" />
            <span
              className={`text-sm ${
                activeLines.lendAPY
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
            checked={activeLines.borrowAPY}
            onCheckedChange={(checked) =>
              setActiveLines((prev) => ({
                ...prev,
                borrowAPY: Boolean(checked),
              }))
            }
            className="data-[state=checked]:border-red-500 data-[state=checked]:bg-red-500"
          />
          <div className="flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-red-500" />
            <span
              className={`text-sm ${
                activeLines.borrowAPY
                  ? "text-red-500"
                  : "text-muted-foreground"
              }`}
            >
              Borrow APY
            </span>
          </div>
        </label>
      </div>

      {/* Current rates display */}
      {interestModel && (
        <div className="mt-4 flex justify-center gap-6 text-sm">
          <div className="text-center">
            <span className="text-muted-foreground">Current Supply APY</span>
            <p className="font-semibold text-green-500">
              {interestModel.currentSupplyRate.toFixed(2)}%
            </p>
          </div>
          <div className="text-center">
            <span className="text-muted-foreground">Current Borrow APY</span>
            <p className="font-semibold text-red-400">
              {interestModel.currentBorrowRate.toFixed(2)}%
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
