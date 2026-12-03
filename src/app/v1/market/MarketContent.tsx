"use client"

import { useMemo, useState, useEffect, useCallback } from "react"
import { observer } from "mobx-react-lite"
import {
  Search,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import useMediaQuery from "@/hooks/useMediaQuery"
import { cn } from "@/lib/utils"
import { marketStore, type MarketFilterType } from "@/stores/marketStore"
import quickBuyStore from "@/stores/quickBuyStore"
import MarketTable from "./MarketTable"
import { getCoinIcon } from "@/utils/portfolioData"
import type { SortingState } from "@tanstack/react-table"
import { useTokensMarket, useTokenSearch } from "@/hooks/api/useMarketData"
import { normalizeTokensMarketData } from "@/lib/api/normalizers"
import { useMarketWebSocket } from "@/hooks/useMarketWebSocket"
import { FEATURES } from "@/config/features"

// Filter options
const FILTERS: { id: MarketFilterType; label: string }[] = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "trending", label: "Trending" },
  { id: "watchlist", label: "Watchlist" },
  { id: "launch-pads", label: "Launch-pads" },
]

// Sort options
const SORT_OPTIONS = [
  { label: "Volume 24h (High to Low)", field: "volume24h", order: "desc" },
  { label: "Volume 24h (Low to High)", field: "volume24h", order: "asc" },
  { label: "Price (High to Low)", field: "price", order: "desc" },
  { label: "Price (Low to High)", field: "price", order: "asc" },
  { label: "Price Change (High to Low)", field: "priceChange24h", order: "desc" },
  { label: "Price Change (Low to High)", field: "priceChange24h", order: "asc" },
  { label: "Market Cap (High to Low)", field: "marketCap", order: "desc" },
  { label: "Market Cap (Low to High)", field: "marketCap", order: "asc" },
  { label: "Liquidity (High to Low)", field: "liquidity", order: "desc" },
  { label: "Liquidity (Low to High)", field: "liquidity", order: "asc" },
  { label: "Name (A to Z)", field: "symbol", order: "asc" },
  { label: "Name (Z to A)", field: "symbol", order: "desc" },
  { label: "Swaps (High to Low)", field: "swaps", order: "desc" },
] as const

// Column filter options
const COLUMN_FILTERS = {
  marketCap: ["All", "< $1B", "$1B - $10B", "$10B - $100B", "> $100B"],
  liquidity: ["All", "Very Low", "Low", "Medium", "High"],
  security: ["All", "Low", "Medium", "High"],
  priceChange: ["All", "Positive", "Negative", "> +5%", "< -5%"],
}

const MarketContent = observer(() => {
  const [sorting, setSorting] = useState<SortingState>([])
  const [isSearchExpanded, setIsSearchExpanded] = useState(false)
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const isMobile = useMediaQuery("(max-width: 768px)")

  // React Query - Fetch market data
  // When WebSocket is enabled: no polling (WS handles real-time)
  // When WebSocket is disabled: 30s polling (reduced from 5s)
  const { data, isLoading, error, refetch, isFetching, dataUpdatedAt } = useTokensMarket(
    { limit: 100 },
    {
      staleTime: 30 * 1000, // 30 seconds
      refetchInterval: FEATURES.DISABLE_MARKET_POLLING ? false : 30 * 1000, // 30s polling
      refetchOnWindowFocus: true,
    }
  )

  // WebSocket for real-time updates (updates React Query cache automatically)
  const { isConnected: wsConnected, isLeader } = useMarketWebSocket({
    enabled: FEATURES.USE_WEBSOCKET_MARKET,
    limit: 100,
    pauseWhenHidden: true,
  })

  // Server-side search: finds any of 6016+ tokens by symbol/name/address
  const isServerSearching = marketStore.searchQuery.trim().length >= 2
  const { data: searchData, isLoading: isSearchLoading } = useTokenSearch(marketStore.searchQuery)

  // Incremental pagination: loads pages beyond initial 100
  const [loadedPages, setLoadedPages] = useState<Array<ReturnType<typeof normalizeTokensMarketData>>>([])
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [hasMoreTokens, setHasMoreTokens] = useState(true)

  // Normalize and process data
  const rawTokens = data?.data?.tokens || []
  const normalizedTokens = normalizeTokensMarketData(rawTokens, false)

  // Update marketStore.marketData for CoinSearch component
  useEffect(() => {
    marketStore.setMarketData(normalizedTokens)
  }, [normalizedTokens])

  const processedData = useMemo(
    () => marketStore.processData(normalizedTokens),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [normalizedTokens, marketStore.filter, marketStore.searchQuery, marketStore.columnFilters]
  )
  const filterCounts = useMemo(
    () => marketStore.getFilterCounts(normalizedTokens),
    [normalizedTokens]
  )

  // All extra tokens from loaded pages (deduped against initial set)
  const extraTokens = useMemo(() => {
    if (loadedPages.length === 0) return []
    const existingAddresses = new Set(normalizedTokens.map(t => t.address))
    return loadedPages.flat().filter(t => !existingAddresses.has(t.address))
  }, [loadedPages, normalizedTokens])

  // Which tokens to display in table
  const displayData = useMemo(() => {
    if (isServerSearching) {
      return normalizeTokensMarketData(searchData?.data?.tokens || [], false)
    }
    if (extraTokens.length > 0) {
      return [...processedData, ...extraTokens]
    }
    return processedData
  }, [isServerSearching, searchData, processedData, extraTokens])

  // Infinite scroll: fetch next page when sentinel is visible
  const handleLoadMore = useCallback(async () => {
    if (isLoadingMore || !hasMoreTokens || isServerSearching) return

    const offset = 100 + loadedPages.length * 100
    setIsLoadingMore(true)
    try {
      const res = await fetch(`/api/tokens/market?limit=100&offset=${offset}`)
      const json = await res.json()
      const tokens = json?.data?.tokens || []
      const normalized = normalizeTokensMarketData(tokens, false)
      setLoadedPages(prev => [...prev, normalized])

      // No more tokens if we got fewer than requested
      if (tokens.length < 100) {
        setHasMoreTokens(false)
      }
    } catch (err) {
      console.error('Load more failed:', err)
    } finally {
      setIsLoadingMore(false)
    }
  }, [isLoadingMore, hasMoreTokens, isServerSearching, loadedPages.length])

  // Event handlers
  const handleFilterChange = (filter: MarketFilterType) => {
    marketStore.setFilter(filter)
  }

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    marketStore.setSearchQuery(e.target.value)
  }

  const handleColumnFilterChange = (column: keyof typeof marketStore.columnFilters, value: string) => {
    marketStore.setColumnFilter(column, value)
  }

  const handleRefresh = () => {
    refetch()
  }

  const handleResetFilters = () => {
    marketStore.resetFilters()
  }

  const toggleSearch = () => {
    setIsSearchExpanded(!isSearchExpanded)
    if (isSearchExpanded) {
      marketStore.setSearchQuery("")
    }
  }

  // Format last updated time
  const formatLastUpdated = (timestamp: number) => {
    if (!timestamp) return "Never updated"
    const seconds = Math.floor((Date.now() - timestamp) / 1000)
    if (seconds < 10) return "Just now"
    if (seconds < 60) return `${seconds}s ago`
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return `${minutes}m ago`
    const hours = Math.floor(minutes / 60)
    return `${hours}h ago`
  }

  return (
    <TooltipProvider>
      <div className="space-y-3">
        {/* Combined Filters & Controls Section - Single Row */}
        <div className="rounded-lg bg-card2 p-2">
          <div className="flex items-center justify-between gap-2">
            {/* Filters Section - Left Side */}
            <div className="flex items-center gap-2 flex-1">
              {/* Mobile Filter Dropdown */}
              <div className="lg:hidden">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant={marketStore.filter !== "all" ? "default" : "outline"}
                      size="sm"
                      className="gap-2"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      <span>{FILTERS.find(f => f.id === marketStore.filter)?.label || "All"}</span>
                      <span className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium",
                        marketStore.filter !== "all"
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}>
                        {filterCounts[marketStore.filter]}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-56" align="start">
                    <div className="space-y-1">
                      <h4 className="font-medium text-sm mb-2">Filter by</h4>
                      {FILTERS.map((filter) => {
                        const count = filterCounts[filter.id]
                        const isActive = marketStore.filter === filter.id

                        return (
                          <Button
                            key={filter.id}
                            variant={isActive ? "default" : "ghost"}
                            size="sm"
                            onClick={() => handleFilterChange(filter.id)}
                            className="w-full justify-between"
                          >
                            <span>{filter.label}</span>
                            <span className={cn(
                              "rounded-full px-2 py-0.5 text-xs font-medium",
                              isActive
                                ? "bg-primary-foreground/20 text-primary-foreground"
                                : "bg-muted text-muted-foreground"
                            )}>
                              {count}
                            </span>
                          </Button>
                        )
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Desktop Filter Chips */}
              <div className="hidden lg:flex flex-wrap items-center gap-2 flex-1">
                {FILTERS.map((filter) => {
                  const count = filterCounts[filter.id]
                  const isActive = marketStore.filter === filter.id

                  return (
                    <Button
                      key={filter.id}
                      variant={isActive ? "default" : "outline"}
                      size="sm"
                      onClick={() => handleFilterChange(filter.id)}
                      className={cn(
                        "gap-2 transition-all",
                        isActive && "shadow-sm"
                      )}
                    >
                      {filter.label}
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          isActive
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {count}
                      </span>
                    </Button>
                  )
                })}

                {/* Active Filter Badge */}
                {marketStore.activeFilterCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResetFilters}
                    className="gap-2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                    Clear {marketStore.activeFilterCount} filter{marketStore.activeFilterCount > 1 ? "s" : ""}
                  </Button>
                )}
              </div>
            </div>

            {/* Controls Section - Right Side */}
            <div className="flex items-center gap-2">
              {/* Quick Buy Amount - Jupiter style */}
              <div className="flex items-center gap-1 rounded-md bg-card3 px-1.5 py-1 sm:gap-1.5 sm:px-2">
                <img src={getCoinIcon('MON')} alt="MON" className="w-4 h-4 rounded-full" />
                <Input
                  type="number"
                  value={quickBuyStore.amount}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value)
                    if (!isNaN(val) && val > 0) {
                      quickBuyStore.setAmount(val)
                    }
                  }}
                  className="w-12 sm:w-16 h-6 sm:h-7 border-none bg-transparent text-xs sm:text-sm font-medium p-0 text-center focus-visible:ring-0"
                  placeholder="0.5"
                />
                <span className="hidden sm:inline text-xs text-muted-foreground">MON</span>
              </div>

              {/* Search Input - Desktop only */}
              <div className="hidden lg:block lg:w-64">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search coins..."
                    value={marketStore.searchQuery}
                    onChange={handleSearchChange}
                    className="pl-8 h-9"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              {/* Search Toggle - Mobile/Tablet only */}
              <Button
                variant="outline"
                size="sm"
                onClick={toggleSearch}
                className="lg:hidden"
              >
                <Search className="h-4 w-4" />
              </Button>

              {/* Combined Filter & Sort Button */}
              {(() => {
                const hasActiveFilters = Object.values(marketStore.columnFilters).some(v => v !== "All")
                const hasActiveSort = sorting.length > 0
                const activeCount = (hasActiveFilters ? 1 : 0) + (hasActiveSort ? 1 : 0)

                const FilterSortContent = (
                  <div className="space-y-4 max-h-[70vh] overflow-y-auto">
                    {/* Sort Section */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-medium">Sort by</h4>
                        {hasActiveSort && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSorting([])}
                            className="h-auto p-0 text-xs text-muted-foreground hover:text-foreground"
                          >
                            Clear
                          </Button>
                        )}
                      </div>
                      <Select
                        value={sorting.length > 0 ? `${sorting[0].id}-${sorting[0].desc ? 'desc' : 'asc'}` : ""}
                        onValueChange={(value) => {
                          if (!value) {
                            setSorting([])
                            return
                          }
                          const [field, order] = value.split('-')
                          setSorting([{ id: field, desc: order === 'desc' }])
                        }}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select sort order" />
                        </SelectTrigger>
                        <SelectContent>
                          {SORT_OPTIONS.map((option, index) => (
                            <SelectItem key={index} value={`${option.field}-${option.order}`}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="border-t pt-4">
                      {/* Filter Section */}
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-medium">Filters</h4>
                        {hasActiveFilters && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleResetFilters}
                            className="h-auto p-0 text-xs text-muted-foreground hover:text-foreground"
                          >
                            Clear all
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Market Cap</label>
                          <Select
                            value={marketStore.columnFilters.marketCap}
                            onValueChange={(value) => handleColumnFilterChange("marketCap", value)}
                          >
                            <SelectTrigger className="h-8">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {COLUMN_FILTERS.marketCap.map((option) => (
                                <SelectItem key={option} value={option}>{option}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Liquidity</label>
                          <Select
                            value={marketStore.columnFilters.liquidity}
                            onValueChange={(value) => handleColumnFilterChange("liquidity", value)}
                          >
                            <SelectTrigger className="h-8">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {COLUMN_FILTERS.liquidity.map((option) => (
                                <SelectItem key={option} value={option}>{option}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Security</label>
                          <Select
                            value={marketStore.columnFilters.security}
                            onValueChange={(value) => handleColumnFilterChange("security", value)}
                          >
                            <SelectTrigger className="h-8">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {COLUMN_FILTERS.security.map((option) => (
                                <SelectItem key={option} value={option}>{option}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Price Change</label>
                          <Select
                            value={marketStore.columnFilters.priceChange}
                            onValueChange={(value) => handleColumnFilterChange("priceChange", value)}
                          >
                            <SelectTrigger className="h-8">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {COLUMN_FILTERS.priceChange.map((option) => (
                                <SelectItem key={option} value={option}>{option}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  </div>
                )

                // Mobile: Drawer, Desktop: Dialog
                return isMobile ? (
                  <Drawer open={isFilterOpen} onOpenChange={setIsFilterOpen}>
                    <DrawerTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className={cn(
                          "gap-1.5",
                          activeCount > 0 && "border-primary text-primary"
                        )}
                      >
                        <SlidersHorizontal className="h-4 w-4" />
                        {activeCount > 0 && (
                          <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
                            {activeCount}
                          </span>
                        )}
                      </Button>
                    </DrawerTrigger>
                    <DrawerContent>
                      <DrawerHeader>
                        <DrawerTitle>Sort & Filter</DrawerTitle>
                      </DrawerHeader>
                      <div className="px-4 pb-6">
                        {FilterSortContent}
                      </div>
                    </DrawerContent>
                  </Drawer>
                ) : (
                  <Dialog open={isFilterOpen} onOpenChange={setIsFilterOpen}>
                    <DialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className={cn(
                          "gap-1.5",
                          activeCount > 0 && "border-primary text-primary"
                        )}
                      >
                        <SlidersHorizontal className="h-4 w-4" />
                        <span className="hidden sm:inline">Sort & Filter</span>
                        {activeCount > 0 && (
                          <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
                            {activeCount}
                          </span>
                        )}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle>Sort & Filter</DialogTitle>
                      </DialogHeader>
                      {FilterSortContent}
                    </DialogContent>
                  </Dialog>
                )
              })()}

              {/* Refresh Button with Tooltip */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRefresh}
                    disabled={isFetching}
                    className="gap-2"
                  >
                    <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="bg-card2 text-xs">
                  <p>{formatLastUpdated(dataUpdatedAt)}</p>
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>

        {/* Search input for mobile - below */}
        {isSearchExpanded && (
          <div className="block sm:hidden w-full px-2">
            <Input
              placeholder="Search coins, market cap, volume..."
              value={marketStore.searchQuery}
              onChange={handleSearchChange}
              className="w-full"
              autoFocus
            />
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="rounded-md border border-red-200 bg-red-500 p-4 text-red-800">
            <p className="font-medium">Error loading market data:</p>
            <p className="text-sm">{error instanceof Error ? error.message : String(error)}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              className="mt-2"
            >
              Try Again
            </Button>
          </div>
        )}

        {/* Market Table — infinite scroll via IntersectionObserver sentinel */}
        <MarketTable
          data={displayData}
          isLoading={isLoading || (isServerSearching && isSearchLoading && displayData.length === 0)}
          onRefresh={handleRefresh}
          lastUpdated={dataUpdatedAt}
          sorting={sorting}
          onSortingChange={setSorting}
          onLoadMore={hasMoreTokens && !isServerSearching ? handleLoadMore : undefined}
          isLoadingMore={isLoadingMore}
        />

        {/* Results count */}
        <div className="flex items-center justify-center text-sm text-muted-foreground">
          {isServerSearching ? (
            <span>
              {isSearchLoading
                ? 'Searching...'
                : `Found ${displayData.length} tokens matching "${marketStore.searchQuery}"`}
            </span>
          ) : (
            <span>
              Showing {displayData.length} of {data?.pagination?.total ?? normalizedTokens.length} tokens
            </span>
          )}
        </div>
      </div>
    </TooltipProvider>
  )
})

MarketContent.displayName = "MarketContent"

export default MarketContent
