"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { observer } from "mobx-react-lite"
import { Search, RefreshCw, SlidersHorizontal, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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
import useMediaQuery from "@/hooks/useMediaQuery"
import { lendingStore, LendingFilterType } from "@/stores/lendingStore"
import { useLendingWebSocket } from "@/hooks/useLendingWebSocket"
import { FEATURES } from "@/config/features"
import { cn } from "@/lib/utils"

import MarketTable from "./LendingMarketTable";
import { LendingMarketData } from "@/types/lending"

interface LendingTableContentProps {
  fallbackData?: LendingMarketData[]
}

// Filter configuration extracted outside component
const FILTER_CONFIG = {
  OPTIONS: ["all", "stable", "volatile", "high-apy", "low-risk"] as const,
  LABELS: {
    all: "All Lending",
    stable: "Stablecoins",
    volatile: "Volatile Assets",
    "high-apy": "High APY",
    "low-risk": "Low Risk",
  }
} as const

// Column filter options for lending
const COLUMN_FILTERS = {
  utilization: ["all", "low", "medium", "high", "critical"],
  supplyAPY: ["all", "< 2%", "2%-4%", "4%-8%", "> 8%"],
  borrowAPY: ["all", "< 2%", "2%-4%", "4%-8%", "> 8%"],
  collateralFactor: ["all", "< 50%", "50%-70%", "> 70%"],
  available: ["all", "< $1M", "$1M-$10M", "$10M-$100M", "> $100M"],
} as const

const LendingTableContent = observer(({
  fallbackData = [],
}: LendingTableContentProps) => {
  const [isSearchExpanded, setIsSearchExpanded] = useState(false)
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const isMobile = useMediaQuery("(max-width: 768px)")

  // WebSocket for real-time lending updates
  const { isConnected: wsConnected, isLeader, refresh: wsRefresh } = useLendingWebSocket({
    enabled: FEATURES.USE_WEBSOCKET_LENDING,
    pauseWhenHidden: true,
    onUpdate: (markets) => {
      // Merge WebSocket updates into existing store data
      // Only update the fields that WebSocket provides, preserve the rest
      const partialUpdates = markets.map(m => ({
        name: m.name,
        symbol: m.symbol,
        address: m.address,
        totalBorrow: m.totalBorrow,
        totalSupply: m.totalSupply,
        borrowAPY: m.borrowAPY,
        supplyAPY: m.supplyAPY,
        utilization: m.utilization,
        available: m.liquidity,
      }))
      lendingStore.mergeWebSocketData(partialUpdates as Partial<LendingMarketData>[])
    }
  })

  // Initialize store with data - runs ONCE on mount
  useEffect(() => {
    // Set initial data if store is empty and we have fallback
    if (lendingStore.lendingData.length === 0 && fallbackData.length > 0) {
      lendingStore.setLendingData(fallbackData)
    }

    // Fetch complete data from API on mount (only once)
    // WebSocket provides partial updates, API gives full field coverage
    lendingStore.fetchLendingData()

    // Only start auto-update polling if WebSocket is disabled
    if (!FEATURES.USE_WEBSOCKET_LENDING) {
      lendingStore.startAutoUpdate()
      return () => {
        lendingStore.stopAutoUpdate()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Empty deps - run only on mount

  // Memoized event handlers
  const handleFilterChange = useCallback((newFilter: LendingFilterType) => {
    lendingStore.setFilter(newFilter)
  }, [])

  const handleRefresh = useCallback(() => {
    lendingStore.refresh()
  }, [])

  const handleSearchToggle = useCallback(() => {
    setIsSearchExpanded(!isSearchExpanded)
    if (isSearchExpanded && lendingStore.searchQuery) {
      lendingStore.setSearchQuery("")
    }
  }, [isSearchExpanded])

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    lendingStore.setSearchQuery(e.target.value)
  }, [])

  const handleColumnFilterChange = useCallback((column: string, value: string) => {
    lendingStore.setColumnFilter(column as any, value)
  }, [])

  const handleClearAllFilters = useCallback(() => {
    lendingStore.resetFilters()
    setIsSearchExpanded(false)
  }, [])

  // Memoized utility functions
  const formatLastUpdated = useCallback((date: Date | null) => {
    if (!date) return "Never updated"
    return `Last updated: ${new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date)}`
  }, [])

  // Memoized filter buttons
  const filterButtons = useMemo(() => (
    FILTER_CONFIG.OPTIONS.map((key) => {
      const count = lendingStore.filterCounts[key] || 0
      const isActive = lendingStore.filter === key

      return (
        <Button
          key={key}
          variant={isActive ? "default" : "outline"}
          size="sm"
          onClick={() => handleFilterChange(key)}
          className={`gap-2 ${isActive ? 'bg-primary text-primary-foreground' : ''}`}
        >
          {FILTER_CONFIG.LABELS[key]}
          <span className={`rounded-full px-2 py-0.5 text-xs ${isActive ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
            }`}>
            {count}
          </span>
        </Button>
      )
    })
  ), [lendingStore.filter, lendingStore.filterCounts, handleFilterChange])

  const hasActiveFilters = useMemo(() => {
    return lendingStore.hasActiveFilters
  }, [lendingStore.hasActiveFilters])

  return (
    <TooltipProvider>
      <div className="space-y-2 md:space-y-4">
        {/* Header with filters and controls */}
        <div className="flex flex-row items-center justify-between gap-4">
          {/* Left side - Filter buttons */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* Mobile: QuickFilter button */}
            <div className="sm:hidden">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm">
                    {FILTER_CONFIG.LABELS[lendingStore.filter]}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-80">
                  <div className="flex flex-wrap items-center gap-2">
                    {filterButtons}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            {/* Desktop: row of buttons */}
            <div className="hidden sm:flex flex-wrap items-center gap-2">
              {filterButtons}
            </div>
          </div>

          {/* Right side - Search, Advanced Filters, and Refresh */}
          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 w-full sm:w-auto justify-end">
            {/* Buttons row: Search toggle, Advanced Filters, Refresh, and Mobile Filter */}
            <div className="flex items-center gap-2 w-full justify-end">

              {isSearchExpanded && (
                <div className="hidden sm:block">
                  <Input
                    placeholder="Search coins, market cap, volume..."
                    value={lendingStore.searchQuery}
                    onChange={handleSearchChange}
                    className="w-full sm:w-64 transition-all duration-200"
                    autoFocus
                  />
                </div>
              )}
              {/* Search toggle button */}
              <Button
                variant="outline"
                size="sm"
                onClick={handleSearchToggle}
                className="gap-2"
              >
                {isSearchExpanded ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
              </Button>

              {/* Filter Button with Dialog/Drawer */}
              {(() => {
                const FilterContent = (
                  <div className="space-y-4">
                    {hasActiveFilters && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleClearAllFilters}
                        className="w-full text-xs text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3 w-3 mr-1" />
                        Clear all filters
                      </Button>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Utilization</label>
                        <Select
                          value={lendingStore.columnFilters.utilization}
                          onValueChange={(value) => handleColumnFilterChange("utilization", value)}
                        >
                          <SelectTrigger className="h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {COLUMN_FILTERS.utilization.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option === "all" ? "All" : option.charAt(0).toUpperCase() + option.slice(1)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Supply APY</label>
                        <Select
                          value={lendingStore.columnFilters.supplyAPY}
                          onValueChange={(value) => handleColumnFilterChange("supplyAPY", value)}
                        >
                          <SelectTrigger className="h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {COLUMN_FILTERS.supplyAPY.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option === "all" ? "All" : option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Borrow APY</label>
                        <Select
                          value={lendingStore.columnFilters.borrowAPY}
                          onValueChange={(value) => handleColumnFilterChange("borrowAPY", value)}
                        >
                          <SelectTrigger className="h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {COLUMN_FILTERS.borrowAPY.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option === "all" ? "All" : option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Collateral Factor</label>
                        <Select
                          value={lendingStore.columnFilters.collateralFactor}
                          onValueChange={(value) => handleColumnFilterChange("collateralFactor", value)}
                        >
                          <SelectTrigger className="h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {COLUMN_FILTERS.collateralFactor.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option === "all" ? "All" : option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="col-span-2">
                        <label className="text-xs font-medium text-muted-foreground">Available Liquidity</label>
                        <Select
                          value={lendingStore.columnFilters.available}
                          onValueChange={(value) => handleColumnFilterChange("available", value)}
                        >
                          <SelectTrigger className="h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {COLUMN_FILTERS.available.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option === "all" ? "All" : option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                )

                return isMobile ? (
                  <Drawer open={isFilterOpen} onOpenChange={setIsFilterOpen}>
                    <DrawerTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className={cn(
                          "gap-1.5",
                          hasActiveFilters && "border-primary text-primary"
                        )}
                      >
                        <SlidersHorizontal className="h-4 w-4" />
                        {lendingStore.activeFilterCount > 0 && (
                          <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
                            {lendingStore.activeFilterCount}
                          </span>
                        )}
                      </Button>
                    </DrawerTrigger>
                    <DrawerContent>
                      <DrawerHeader>
                        <DrawerTitle>Filter</DrawerTitle>
                      </DrawerHeader>
                      <div className="px-4 pb-6">
                        {FilterContent}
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
                          hasActiveFilters && "border-primary text-primary"
                        )}
                      >
                        <SlidersHorizontal className="h-4 w-4" />
                        <span className="hidden sm:inline">Filter</span>
                        {lendingStore.activeFilterCount > 0 && (
                          <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
                            {lendingStore.activeFilterCount}
                          </span>
                        )}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle>Filter</DialogTitle>
                      </DialogHeader>
                      {FilterContent}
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
                    disabled={lendingStore.isLoading}
                    className="gap-2"
                  >
                    <RefreshCw className={`h-4 w-4 ${lendingStore.isLoading ? 'animate-spin' : ''}`} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="bg-card2 text-xs">
                  <p>{formatLastUpdated(lendingStore.lastUpdated)}</p>
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

        </div>
        {/* Search input for mobile - below */}
        {isSearchExpanded && (
          <div className="block sm:hidden w-full px-2">
            <Input
              placeholder="Search lending markets..."
              value={lendingStore.searchQuery}
              onChange={handleSearchChange}
              className="w-full"
              autoFocus
            />
          </div>
        )}

        {/* Error state */}
        {lendingStore.error && (
          <div className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
            <p className="font-medium">Error loading lending data:</p>
            <p className="text-sm">{lendingStore.error}</p>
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

        {/* Lending Market Table */}
        <MarketTable
          data={lendingStore.filteredData}
          isLoading={lendingStore.isLoading}
          onRefresh={handleRefresh}
          lastUpdated={lendingStore.lastUpdated}
        />

        {/* Results count */}
        <div className="flex items-center justify-center text-sm text-muted-foreground">
          <span>Showing {lendingStore.filteredData.length} of {lendingStore.lendingData.length} lending markets</span>
        </div>
      </div>
    </TooltipProvider>
  )
})

LendingTableContent.displayName = "LendingTableContent"

export default LendingTableContent
