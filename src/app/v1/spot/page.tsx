"use client"

import { useEffect, useState, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import dynamic from "next/dynamic"
import { latestTradeStore } from "@/stores/LatestTradeStore"
import { useStore } from "@/stores/storeProvider"
import tradingModeStore from "@/stores/tradingModeStore"
import { observer } from "mobx-react-lite"

import { cn } from "@/lib/utils"
import useMediaQuery from "@/hooks/useMediaQuery"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { PanelRightClose, PanelRightOpen } from "lucide-react"
import BalancesPositions from "@/components/BalancesPositions"
import { CoinDetailSkeleton } from "@/components/CoinDetailSkeleton"
import CryptoDropdownPopover from "@/components/CryptoDropdownPopover"
import { safePrice, safeCurrency, normalizeTokensMarketData } from "@/lib/api/normalizers"
import { TOKEN_LIST, getMarketDataSymbol, getMarketDataAddress, isNativeMON, getTokenListForNetwork } from "@/config/tokens"
import { isSynced } from "@/lib/token-registry"
import networkStore from "@/stores/networkStore"
import { selectedCoinStore } from "@/stores/selectedCoinStore"
import { marketStore } from "@/stores/marketStore"
import { useTokensMarket } from "@/hooks/api/useMarketData"

// Lazy load heavy components
const BuySellForm = dynamic(() => import("./BuySellForm"), {
  loading: () => <Skeleton className="h-[400px] w-full rounded-lg" />,
  ssr: false,
})
import CryptoDetails from "./CryptoDetails"
import LatestTrades from "./LatestTrade"
import SpotDataWrapper from "./SpotDataWrapper"
import TokenInfoPanel from "./TokenInfoPanel"
import TokenInfoCompact from "./TokenInfoCompact"

const TRADES_PANEL_KEY = "gwei_show_trades_panel"
const TOKEN_INFO_PANEL_KEY = "gwei_show_token_info_panel"

const Swap: React.FC = observer(() => {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { selectedCoinStore: storeSelectedCoin } = useStore()
  const [soloMode, setSoloMode] = useState("trade")
  const [showTradesPanel, setShowTradesPanel] = useState(true)
  const [showTokenInfoPanel, setShowTokenInfoPanel] = useState(false)
  const [isMounted, setIsMounted] = useState(false) // For hydration safety
  const [isRegistrySynced, setIsRegistrySynced] = useState(false) // Track registry sync reactively
  const isMobile = useMediaQuery("(max-width: 768px)")

  // Read isLiteMode only after mount to avoid hydration mismatch
  const isLiteMode = isMounted ? tradingModeStore.isLiteMode : false

  // Ensure stores are initialized on client
  useEffect(() => {
    setIsMounted(true)
    networkStore.init()
    tradingModeStore.init()
    // Load panel preferences
    const savedTrades = localStorage.getItem(TRADES_PANEL_KEY)
    if (savedTrades !== null) {
      setShowTradesPanel(savedTrades === "true")
    }
    const savedTokenInfo = localStorage.getItem(TOKEN_INFO_PANEL_KEY)
    if (savedTokenInfo !== null) {
      setShowTokenInfoPanel(savedTokenInfo === "true")
    }

    // Check initial sync status
    setIsRegistrySynced(isSynced())
  }, [])

  // Poll for registry sync (token data from API)
  // This is needed because isSynced() is not reactive
  useEffect(() => {
    if (isRegistrySynced) return // Already synced, no need to poll

    const checkSync = () => {
      if (isSynced()) {
        setIsRegistrySynced(true)
      }
    }

    // Check every 500ms until synced (reduces CPU usage vs 100ms)
    const interval = setInterval(checkSync, 500)

    // Cleanup after 10 seconds max (prevent infinite polling)
    const timeout = setTimeout(() => {
      clearInterval(interval)
      // Force synced state after timeout to prevent infinite loading
      setIsRegistrySynced(true)
    }, 10000)

    return () => {
      clearInterval(interval)
      clearTimeout(timeout)
    }
  }, [isRegistrySynced])

  // Toggle trades panel visibility
  const toggleTradesPanel = () => {
    const newValue = !showTradesPanel
    setShowTradesPanel(newValue)
    localStorage.setItem(TRADES_PANEL_KEY, String(newValue))
  }

  // Toggle token info panel visibility
  const toggleTokenInfoPanel = () => {
    const newValue = !showTokenInfoPanel
    setShowTokenInfoPanel(newValue)
    localStorage.setItem(TOKEN_INFO_PANEL_KEY, String(newValue))
  }

  // Load market data proactively to get token logo + primaryPair for chart
  // Shares React Query cache with CryptoTabs - no extra HTTP call when cache is warm
  const { data: marketDataResponse } = useTokensMarket({ limit: 100 }, { enabled: true })

  useEffect(() => {
    if (marketDataResponse?.data?.tokens) {
      const normalized = normalizeTokensMarketData(marketDataResponse.data.tokens)
      marketStore.setMarketData(normalized)
    }
  }, [marketDataResponse])

  // Get address from query params
  const address = searchParams.get("address")
  const pairAddress = searchParams.get("pair") || undefined

  // If no address provided, redirect to first available token
  useEffect(() => {
    if (!address) {
      if (selectedCoinStore.selectedCoin) {
        const tokenAddress = selectedCoinStore.selectedCoin.address || selectedCoinStore.selectedCoin.symbol
        router.replace(`/spot?address=${tokenAddress}`)
      } else if (marketStore.marketData.length > 0) {
        const firstCoin = marketStore.marketData[0]
        selectedCoinStore.setSelectedCoin(firstCoin)
        router.replace(`/spot?address=${firstCoin.address}`)
      }
    }
  }, [address, router])

  // Lookup symbol from address using multiple sources
  const currentTokenList = getTokenListForNetwork(networkStore.currentNetwork)

  // 1. First try static token list
  const staticToken = currentTokenList.find(t => t.address.toLowerCase() === (address?.toLowerCase() || ""))

  // 2. Then try marketStore (has all discovered tokens from API)
  const marketToken = marketStore.marketData.find(t => t.address?.toLowerCase() === address?.toLowerCase())

  // 3. Finally check selectedCoinStore (might already have the right token)
  const selectedCoin = selectedCoinStore.selectedCoin
  const storeToken = selectedCoin?.address?.toLowerCase() === address?.toLowerCase() ? selectedCoin : null

  // Use first available symbol, fallback to WMON
  const symbol = staticToken?.symbol || marketToken?.symbol || storeToken?.symbol || "WMON"

  // Check if address is valid format (0x + 40 hex chars)
  const isValidAddressFormat = address ? /^0x[a-fA-F0-9]{40}$/.test(address) : false

  // For chart/market data: MON uses WMON's data (they share the same DEX pairs)
  // Display symbol stays as MON/WMON, but chart uses WMON data for both
  const chartSymbol = getMarketDataSymbol(symbol)
  const chartAddress = getMarketDataAddress(address || "")

  // Use URL pairAddress if set, OR fall back to marketToken's primaryPair
  // This enables chart to load instantly on first visit (no backend pair lookup needed)
  const effectivePairAddress = pairAddress || marketToken?.primaryPair?.pairAddress || undefined

  // sinkron URL -> store
  // Sync whenever address changes, regardless of whether token is in static list
  // This ensures discovered tokens (from market API) also get synced
  useEffect(() => {
    if (address) {
      // Pass logo from marketToken (has API logo URL) so trigger button shows correct icon
      const logo = marketToken?.logo ?? staticToken?.logoUrl ?? null
      storeSelectedCoin.syncWithUrl(symbol, address, logo)
    }
  }, [symbol, storeSelectedCoin, address, marketToken?.logo, staticToken?.logoUrl])

  // Set default tab for mobile
  useEffect(() => {
    if (isMobile && !soloMode) {
      setSoloMode("trade")
    }
  }, [isMobile])

  // Listen for tab changes from URL params
  useEffect(() => {
    const tabFromUrl = searchParams.get("tab")
    if (tabFromUrl && ["trade", "transactions", "tables"].includes(tabFromUrl)) {
      setSoloMode(tabFromUrl)
    }
  }, [searchParams])

  // Listen for tab changes from postMessage
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === "TAB_CHANGE") {
        const newTab = event.data.tab
        if (["trade", "transactions", "tables"].includes(newTab)) {
          setSoloMode(newTab)
        }
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  // OPTIMIZED: Only show skeleton for truly invalid states, not during transitions
  // Handle no address - redirect is happening
  if (!address) {
    return <CoinDetailSkeleton />
  }

  // Wait for client-side mount to avoid hydration mismatch with MobX stores
  // Server always renders skeleton, client matches on first render, then updates
  if (!isMounted) {
    return <CoinDetailSkeleton />
  }

  // Handle token validation with proper loading state
  // 1. If registry not synced yet AND no token found anywhere → show skeleton (still loading)
  // 2. If address format is invalid → show error
  // 3. Otherwise proceed (allow any valid address, even if token not in our list)
  const hasAnyToken = staticToken || marketToken || storeToken
  if (!hasAnyToken && !isRegistrySynced) {
    // Registry still loading, token might exist - show skeleton
    return <CoinDetailSkeleton />
  }

  if (!isValidAddressFormat) {
    // Invalid address format - show error
    return (
      <div className="flex h-full items-center justify-center text-white">
        <div className="text-center">
          <p className="mb-2 text-xl font-semibold">Invalid address</p>
          <p className="text-sm text-gray-400">The address format is invalid: {address}</p>
        </div>
      </div>
    )
  }

  // Token not in registry but address is valid - proceed anyway
  // This allows trading any token, the API will provide data

  // REMOVED: Skeleton for !selectedCoin - layout renders immediately now
  // Data loading is handled at component level (SpotDataWrapper)

  // Mobile tab visibility logic
  const showTradeTab = isMobile && soloMode === "trade"
  const showTransactionsTab = isMobile && soloMode === "transactions"
  const showTablesTab = isMobile && soloMode === "tables"
  const isMobileWithTab = isMobile && soloMode

  // Lite mode - simple centered swap view
  if (isLiteMode) {
    return (
      <SpotDataWrapper symbol={chartSymbol} address={chartAddress}>
        <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
          <div className="w-full max-w-md">
            <Card className="p-4">
              <BuySellForm />
            </Card>
          </div>
        </div>
      </SpotDataWrapper>
    )
  }

  // Pro mode - full trading view
  return (
    <SpotDataWrapper symbol={chartSymbol} address={chartAddress}>
      <div
        className="text-white md:m-4 md:pb-12 relative"
        data-visible-mode={soloMode || "trade"}
      >
      {/* Token Info Panel - Left side, desktop only (temporarily disabled) */}
      {/* {!isMobile && (
        <TokenInfoPanel
          isOpen={showTokenInfoPanel}
          onToggle={toggleTokenInfoPanel}
        />
      )} */}

      <div className="flex flex-col gap-2">
        {/* Mobile Tab Toggle at Top */}
        <div className="md:hidden">
          <div className="inline-flex w-full overflow-hidden rounded-lg bg-card2 p-1">
            <Button
              variant="ghost"
              onClick={() => setSoloMode("trade")}
              className={cn(
                "flex-1 rounded-lg px-6 py-3 text-sm",
                soloMode === "trade" && "bg-accent"
              )}
            >
              Trade
            </Button>
            <Button
              variant="ghost"
              onClick={() => setSoloMode("transactions")}
              className={cn(
                "flex-1 rounded-lg px-6 py-3 text-sm",
                soloMode === "transactions" && "bg-accent"
              )}
            >
              Transactions
            </Button>
            <Button
              variant="ghost"
              onClick={() => setSoloMode("tables")}
              className={cn(
                "flex-1 rounded-lg px-6 py-3 text-sm",
                soloMode === "tables" && "bg-accent"
              )}
            >
              Tables
            </Button>
          </div>
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-12 xl:grid-cols-10 gap-2">
          {/* Header */}
          <Card className="col-span-12 row-span-1 md:col-span-9 md:row-start-1 xl:col-span-8">
            <div className="flex w-full flex-row items-center justify-between gap-4 rounded-lg md:flex-row">
              <div className="flex items-center space-x-0 md:space-x-2">
                <CryptoDropdownPopover />
              </div>
              <div className="flex items-center gap-4 text-[9px] md:gap-6 md:text-[11px]">
                <div>
                  <span className="text-gray-400">
                    <span className="hidden md:inline">24H </span>Change :
                  </span>
                  <span className="block text-sm font-semibold md:text-lg">
                    {safePrice(latestTradeStore.currentPrice)}
                    <span
                      className={`ms-1 hidden text-xs md:inline ${
                        latestTradeStore.stats.priceChange24h >= 0
                          ? "text-green-500"
                          : "text-red-500"
                      }`}
                    >
                      {latestTradeStore.stats.priceChange24h >= 0 ? "+" : ""}
                      {latestTradeStore.stats.priceChange24h.toFixed(2)}%
                    </span>
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">
                    <span className="hidden md:inline">24H </span>Low/High :
                  </span>
                  <span className="block text-sm font-semibold md:text-lg">
                    {safePrice(latestTradeStore.stats.low24h)}/
                    {safePrice(latestTradeStore.stats.high24h)}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">
                    <span className="hidden md:inline">24H </span>Volume :
                  </span>
                  <span className="block text-sm font-semibold md:text-lg">
                    {safeCurrency(latestTradeStore.stats.volume24h)}
                  </span>
                </div>
                {/* Toggle Trades Panel Button - Desktop only */}
                <button
                  onClick={toggleTradesPanel}
                  className="hidden md:flex items-center gap-1 px-2 py-1 rounded-md bg-card3 hover:bg-card3/80 transition-colors text-muted-foreground hover:text-white"
                  title={showTradesPanel ? "Hide Trades" : "Show Trades"}
                >
                  {showTradesPanel ? (
                    <PanelRightClose className="w-4 h-4" />
                  ) : (
                    <PanelRightOpen className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </Card>

          {/* Trade Section - Use CSS visibility on mobile to preserve TradingView state */}
          <div
            className={cn(
              "col-span-12 row-span-1 row-start-3 md:col-span-3 md:row-span-2 xl:col-span-2 flex flex-col gap-2",
              isMobile && !showTradeTab && "hidden"
            )}
            data-section="trade"
          >
            <Card>
              <BuySellForm />
            </Card>
            <Card className="hidden md:block">
              <TokenInfoCompact />
            </Card>
          </div>

          {/* Right area (details + latest trades) - Always mounted, use CSS visibility */}
          <div
            className={cn(
              isMobileWithTab ? "col-span-12" : "col-span-5",
              "row-start-2 md:col-span-9 md:row-start-2 xl:col-span-8",
              isMobile && !showTradeTab && !showTransactionsTab && "hidden"
            )}
          >
            <div className="grid h-full w-full grid-cols-12 gap-2 xl:grid-cols-11">
              {/* CryptoDetails - Always mounted on mobile, use CSS visibility to preserve TradingView */}
              <Card
                className={cn(
                  "col-span-12 rounded-lg bg-card2 p-2 sm:grid",
                  showTradesPanel ? "md:col-span-8 xl:col-span-8" : "md:col-span-12 xl:col-span-11",
                  isMobile && !showTradeTab && "hidden"
                )}
                data-section="chart"
              >
                <CryptoDetails symbol={chartSymbol} tokenAddress={chartAddress} pairAddress={effectivePairAddress} />
              </Card>

              {/* LatestTrades - Show on transactions tab or desktop, hidden when panel is collapsed */}
              <Card
                className={cn(
                  "col-span-12 rounded-lg md:col-span-4 xl:col-span-3",
                  (!showTradesPanel || (isMobile && !showTransactionsTab)) && "hidden"
                )}
                data-section="latest-trades"
              >
                <LatestTrades />
              </Card>
            </div>
          </div>

          {/* BalancesPositions - Show on tables tab or desktop */}
          <Card
            className={cn(
              "row-sta col-span-12 md:col-span-12 md:row-start-3 lg:col-span-10",
              isMobile && !showTablesTab && "hidden"
            )}
          >
            <BalancesPositions />
          </Card>
        </div>
      </div>
    </div>
    </SpotDataWrapper>
  )
})

// Wrap with Suspense for useSearchParams() to work correctly
function SpotPage() {
  return (
    <Suspense fallback={<CoinDetailSkeleton />}>
      <Swap />
    </Suspense>
  )
}

export default SpotPage
