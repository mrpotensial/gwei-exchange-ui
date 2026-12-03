"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { useStore } from "@/stores/storeProvider"
import { observer } from "mobx-react-lite"

import { cn } from "@/lib/utils"
import useMediaQuery from "@/hooks/useMediaQuery"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import BalancesPositions from "@/components/BalancesPositions"
import { CoinDetailSkeleton } from "@/components/CoinDetailSkeleton"
import CryptoDropdownPopover from "@/components/CryptoDropdownPopover"
import { lendingStore } from "@/stores/lendingStore"

import LendingBorrowingComponent from "./LendingBorrowingComponent"
import LendingSection from "./LendingSection"

// Market data interface
interface MarketData {
  name: string
  symbol: string
  address: string
  totalSupply: string
  totalSupplyRaw: string
  totalBorrow: string
  totalBorrowRaw: string
  supplyAPY: string
  borrowAPY: string
  utilization: string
  utilizationPercent: number
  available: string
  availableRaw: string
  ltv: string
  liquidationLTV: string
  liquidationBonus: string
  collateralFactor: string
  reserveFactor: string
  priceUSD: string
  borrowingEnabled: boolean
  usageAsCollateralEnabled: boolean
}

const LendMarketDetailPage: React.FC = observer(() => {
  const { address: tokenAddress } = useParams()
  const searchParams = useSearchParams()
  const { selectedCoinStore } = useStore()
  const [soloMode, setSoloMode] = useState("lend")
  const isMobile = useMediaQuery("(max-width: 768px)")
  const [marketData, setMarketData] = useState<MarketData | null>(null)
  const [isLoadingMarket, setIsLoadingMarket] = useState(true)
  const [chartRefreshKey, setChartRefreshKey] = useState(0)

  const handleTransactionSuccess = useCallback(() => {
    setChartRefreshKey(prev => prev + 1)
  }, [])

  // Fetch market data from store or API by address
  useEffect(() => {
    if (!tokenAddress) return

    const addr = String(tokenAddress).toLowerCase()

    const fetchMarketData = async () => {
      setIsLoadingMarket(true)
      try {
        // Ensure store has data
        if (lendingStore.lendingData.length === 0) {
          await lendingStore.fetchLendingData()
        }

        // Look up by address in store
        const storeData = lendingStore.lendingData.find(
          (m) => m.address.toLowerCase() === addr
        )

        if (storeData) {
          setMarketData(storeData as unknown as MarketData)
          setIsLoadingMarket(false)
          return
        }

        // Fallback: fetch from frontend /api/lending (on-chain data)
        const response = await fetch("/api/lending")
        if (response.ok) {
          const data = await response.json()
          if (Array.isArray(data)) {
            const market = data.find(
              (m: MarketData) => m.address.toLowerCase() === addr
            )
            if (market) {
              setMarketData(market)
              // Also populate the store so other components benefit
              lendingStore.setLendingData(data)
            }
          }
        }
      } catch (error) {
        console.error("Error fetching market data:", error)
      } finally {
        setIsLoadingMarket(false)
      }
    }

    fetchMarketData()
  }, [tokenAddress])

  // Sync selected coin with URL (once we have market data)
  useEffect(() => {
    if (typeof tokenAddress === "string" && marketData) {
      selectedCoinStore.syncWithUrl(marketData.symbol, marketData.address)
    }
    return () => {
      selectedCoinStore.setSelectedCoin(null)
    }
  }, [tokenAddress, marketData, selectedCoinStore])

  // Set default tab for mobile
  useEffect(() => {
    if (isMobile && !soloMode) {
      setSoloMode("lend")
    }
  }, [isMobile])

  // Listen for tab changes from URL params
  useEffect(() => {
    const tabFromUrl = searchParams.get("tab")
    if (tabFromUrl && ["lend", "chart", "transaction"].includes(tabFromUrl)) {
      setSoloMode(tabFromUrl)
    }
  }, [searchParams])

  // Listen for tab changes from postMessage
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === "TAB_CHANGE") {
        const newTab = event.data.tab
        if (["lend", "chart", "transaction"].includes(newTab)) {
          setSoloMode(newTab)
        }
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  if (!marketData || isLoadingMarket) {
    return <CoinDetailSkeleton />
  }

  // Mobile tab visibility logic
  const showLendTab = isMobile && soloMode === "lend"
  const showChartTab = isMobile && soloMode === "chart"
  const showTransactionTab = isMobile && soloMode === "transaction"
  const isMobileWithTab = isMobile && soloMode

  const formatNumber = (num: number) => {
    if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(1) + "B"
    if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + "M"
    if (num >= 1_000) return (num / 1_000).toFixed(1) + "K"
    return num.toFixed(2)
  }

  // Parse market data values
  const parseValue = (value: string | undefined): number => {
    if (!value) return 0
    // Remove $ and suffixes like M, K, B
    const cleaned = value.replace(/[$,%]/g, "")
    const num = parseFloat(cleaned)
    if (value.includes("M")) return num * 1_000_000
    if (value.includes("K")) return num * 1_000
    if (value.includes("B")) return num * 1_000_000_000
    return num
  }

  // Calculate reserve size (total supply in USD)
  const reserveSize = marketData ? parseValue(marketData.totalSupply) : 0
  const utilization = marketData?.utilization || "0%"
  const available = marketData ? parseValue(marketData.available) : 0
  const totalBorrow = marketData ? parseValue(marketData.totalBorrow) : 0
  const lendAPY = marketData?.supplyAPY || "0%"
  const borrowAPY = marketData?.borrowAPY || "0%"

  // Calculate limits based on collateral factor
  const collateralFactor = marketData ? parseFloat(marketData.collateralFactor || "0.75") : 0.75
  const lendLimit = reserveSize * 2 // Double the current supply as limit
  const borrowLimit = reserveSize * collateralFactor // Borrowable based on collateral

  return (
    <div
      className="text-white md:m-4 md:pb-12"
      data-visible-mode={soloMode || "lend"}
    >
      <div className="flex flex-col gap-2">
        {/* Mobile Tab Toggle at Top */}
        <div className="md:hidden">
          <div className="inline-flex w-full overflow-hidden rounded-lg bg-card2 p-1">
            <Button
              variant="ghost"
              onClick={() => setSoloMode("lend")}
              className={cn(
                "flex-1 rounded-lg px-6 py-3 text-sm",
                soloMode === "lend" && "bg-accent"
              )}
            >
              Lend
            </Button>
            <Button
              variant="ghost"
              onClick={() => setSoloMode("chart")}
              className={cn(
                "flex-1 rounded-lg px-6 py-3 text-sm",
                soloMode === "chart" && "bg-accent"
              )}
            >
              Chart
            </Button>
            <Button
              variant="ghost"
              onClick={() => setSoloMode("transaction")}
              className={cn(
                "flex-1 rounded-lg px-6 py-3 text-sm",
                soloMode === "transaction" && "bg-accent"
              )}
            >
              Transaction
            </Button>
          </div>
        </div>
        {/* Content Grid */}
        <div className="grid grid-cols-12 gap-2">
          {/* Header */}
          <Card className="col-span-12 row-span-1 md:col-span-9 md:row-start-1 xl:col-span-10">
            <div className="flex w-full flex-row items-center justify-between gap-4 rounded-lg md:flex-row">
              <div className="flex items-center space-x-0 md:space-x-2">
                <CryptoDropdownPopover />
              </div>
              <div className="flex gap-4 text-[9px] md:text-[11px]">
                <div>
                  <span className="text-gray-400">Reserve Size</span>
                  <span className="block text-sm font-semibold md:text-lg">
                    ${formatNumber(reserveSize)}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">Utilization</span>
                  <span className="block text-sm font-semibold md:text-lg">
                    {utilization}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">Supply APY</span>
                  <span className="block text-sm font-semibold text-green-500 md:text-lg">
                    {lendAPY}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">Borrow APY</span>
                  <span className="block text-sm font-semibold text-red-400 md:text-lg">
                    {borrowAPY}
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {/* Lend Form - Show on lend tab or desktop */}
          {(!isMobile || showLendTab) && (
            <Card
              className="col-span-12 row-span-1 row-start-2 md:col-span-3 md:row-span-2 xl:col-span-2"
              data-section="lend"
            >
              <LendingBorrowingComponent onTransactionSuccess={handleTransactionSuccess} />
            </Card>
          )}

          {/* Chart Area */}
          {/* Lending Section - Show on chart tab or desktop */}
          {(!isMobile || showChartTab) && (
            <div
              className={cn(
                isMobileWithTab ? "col-span-12" : "col-span-5",
                "row-start-2 md:col-span-9 md:row-start-2 xl:col-span-10"
              )}
            >
              <div className="grid h-full w-full grid-cols-12 gap-2 xl:grid-cols-11">
                <Card
                  className="col-span-12 rounded-lg bg-card2 p-2 sm:grid"
                  data-section="chart"
                >
                  <LendingSection
                    reserveSize={reserveSize}
                    utilization={utilization}
                    interestCountdown="--:--:--"
                    lendAvailable={available}
                    lendTotal={reserveSize}
                    lendLimit={lendLimit}
                    lendAPY={lendAPY}
                    borrowAvailable={available}
                    borrowTotal={totalBorrow}
                    borrowLimit={borrowLimit}
                    borrowAPY={borrowAPY}
                    symbol={marketData?.symbol}
                    utilizationPercent={marketData?.utilizationPercent || 0}
                    refreshKey={chartRefreshKey}
                  />
                </Card>
              </div>
            </div>
          )}

          {/* BalanceArea - Show on transaction tab or desktop */}
          {(!isMobile || showTransactionTab) && (
            <Card className="col-span-12 md:col-span-12 md:row-start-3 lg:col-span-10">
              <BalancesPositions />
            </Card>
          )}
        </div>
      </div>
    </div>
  )
})

export default LendMarketDetailPage
