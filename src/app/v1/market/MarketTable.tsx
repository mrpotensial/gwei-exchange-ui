"use client"
// components/dashboard/MarketTable.tsx
import React, { useMemo, useCallback, memo, useRef, useEffect } from "react"
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
} from "@tanstack/react-table"
import { ArrowDown, ArrowUp, ArrowUpDown, RefreshCw, Shield, ShieldCheck, Copy, Check } from "lucide-react"
import { observer } from "mobx-react-lite"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import type { TokenMarketData } from '@/lib/api/types'
import { safeCurrency, safePercentage, safePrice } from '@/lib/api/normalizers'
import { getCoinIcon, getAddressColor, hasKnownIcon } from '@/utils/portfolioData'
import { QuickBuyButton } from '@/components/market/QuickBuyButton'

// Helper to determine color for security icon
const getSecurityColor = (security: number | null): string => {
  if (!security) return 'text-gray-500'
  if (security >= 80) return 'text-green-500'
  if (security >= 60) return 'text-yellow-500'
  return 'text-red-500'
}

// Helper to get security label
const getSecurityLabel = (security: number | null): string => {
  if (!security) return 'Unknown'
  if (security >= 80) return 'High'
  if (security >= 60) return 'Medium'
  return 'Low'
}

// Helper to format age
const formatAge = (age: number | null): string => {
  if (!age) return '-'
  const days = Math.floor(age / 86400)
  if (days < 1) return '<1d'
  if (days < 30) return `${days}d`
  const months = Math.floor(days / 30)
  return `${months}mo`
}

// Props untuk komponen ini
interface MarketTableProps {
  data: TokenMarketData[]
  isLoading?: boolean
  onRefresh?: () => void
  lastUpdated?: number // Unix timestamp
  sorting?: SortingState
  onSortingChange?: (sorting: SortingState) => void
  /** Called when user scrolls near the bottom — triggers loading the next page */
  onLoadMore?: () => void
  /** True while the next page is being fetched */
  isLoadingMore?: boolean
}

// Configuration constants extracted outside component
const TABLE_CONFIG = {
  SKELETON_ROWS: 5,
  MOBILE_COLUMNS: ["Coins / Volume", "MarketCap / 24H Change"],
  PRICE_CHANGE_COLORS: {
    positive: "text-green-500",
    negative: "text-red-500",
  },
} as const

// Identicon component - shows colored circle with first letter when no logo
const TokenIdenticon = memo(({ symbol, address }: { symbol: string; address: string }) => {
  const bgColor = getAddressColor(address)
  const letter = (symbol || '?')[0].toUpperCase()

  return (
    <div
      className="h-8 w-8 rounded-full flex items-center justify-center text-white font-bold text-sm"
      style={{ backgroundColor: bgColor }}
    >
      {letter}
    </div>
  )
})
TokenIdenticon.displayName = 'TokenIdenticon'

// Memoized cell components
const CoinCell = memo(({ logo, name, symbol, address }: { logo: string | null; name: string; symbol: string; address: string }) => {
  const [copied, setCopied] = useState(false)
  const [imgError, setImgError] = useState(false)

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (address) {
      try {
        await navigator.clipboard.writeText(address)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } catch (err) {
        console.error('Failed to copy:', err)
      }
    }
  }

  // Determine what to show for the icon
  const knownIcon = getCoinIcon(symbol, { address })
  const shouldUseImg = logo || knownIcon
  const showIdenticon = !shouldUseImg || imgError

  return (
    <div className="flex items-center space-x-2">
      {showIdenticon ? (
        <TokenIdenticon symbol={symbol} address={address} />
      ) : (
        <img
          src={logo || knownIcon}
          alt={name}
          className="h-8 w-8 rounded-full"
          onError={() => setImgError(true)}
        />
      )}
      <div className="flex flex-col">
        <div className="flex items-center gap-2">
          <span className="font-medium">{name}</span>
          {address && (
            <button
              onClick={handleCopy}
              className="opacity-70 hover:opacity-100 transition-opacity p-0.5 hover:bg-accent rounded"
              title={copied ? "Copied!" : "Copy address"}
            >
              {copied ? (
                <Check className="h-3 w-3 text-green-500" />
              ) : (
                <Copy className="h-3 w-3 text-muted-foreground" />
              )}
            </button>
          )}
        </div>
        <span className="font-small">{symbol}</span>
      </div>
    </div>
  )
})
CoinCell.displayName = 'CoinCell'

const PriceChangeCell = memo(({ priceChange }: { priceChange: number }) => {
  const isPositive = priceChange >= 0
  const formatted = safePercentage(priceChange, 2)
  return (
    <span className={isPositive ? TABLE_CONFIG.PRICE_CHANGE_COLORS.positive : TABLE_CONFIG.PRICE_CHANGE_COLORS.negative}>
      {formatted}
    </span>
  )
})
PriceChangeCell.displayName = 'PriceChangeCell'

// ActionCell now uses QuickBuyButton for instant buy
const ActionCell = memo(({ token }: { token: TokenMarketData }) => (
  <QuickBuyButton token={token} />
))
ActionCell.displayName = 'ActionCell'

const LoadingSkeleton = memo(() => (
  <Card className="w-full">
    <div className="p-4">
      {Array.from({ length: TABLE_CONFIG.SKELETON_ROWS }).map((_, index) => (
        <div key={index} className="flex items-center space-x-4 py-3">
          <Skeleton className="h-8 w-8 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-3 w-1/6" />
          </div>
          <Skeleton className="h-4 w-1/8" />
          <Skeleton className="h-4 w-1/8" />
          <Skeleton className="h-8 w-16" />
        </div>
      ))}
    </div>
  </Card>
))
LoadingSkeleton.displayName = 'LoadingSkeleton'

const MarketTable: React.FC<MarketTableProps> = observer(({
  data,
  isLoading = false,
  onRefresh,
  lastUpdated,
  sorting: externalSorting,
  onSortingChange: externalOnSortingChange,
  onLoadMore,
  isLoadingMore = false,
}) => {
  const router = useRouter()

  // Infinite scroll: observe sentinel element inside each ScrollArea viewport
  const desktopSentinelRef = useRef<HTMLDivElement>(null)
  const mobileSentinelRef = useRef<HTMLDivElement>(null)
  const loadMoreRef = useRef(onLoadMore)
  const isLoadingMoreRef = useRef(isLoadingMore)
  loadMoreRef.current = onLoadMore
  isLoadingMoreRef.current = isLoadingMore

  useEffect(() => {
    if (!onLoadMore) return

    const setupObserver = (sentinel: HTMLDivElement | null) => {
      if (!sentinel) return null
      const viewport = sentinel.closest('[data-radix-scroll-area-viewport]') as Element | null
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting && !isLoadingMoreRef.current) {
            loadMoreRef.current?.()
          }
        },
        {
          root: viewport,
          rootMargin: '0px 0px 150px 0px',
          threshold: 0,
        }
      )
      observer.observe(sentinel)
      return observer
    }

    const desktopObserver = setupObserver(desktopSentinelRef.current)
    const mobileObserver = setupObserver(mobileSentinelRef.current)

    return () => {
      desktopObserver?.disconnect()
      mobileObserver?.disconnect()
    }
  }, [onLoadMore])

  // Function to handle row click and navigate to spot page with query params
  const handleRowClick = useCallback((token: { symbol: string; address: string; pairAddress?: string }) => {
    // Use query params instead of dynamic route for better performance (prevents full page re-render)
    // If primaryPair is available, pass the pairAddress as query param for TradingView chart
    if (token.pairAddress) {
      router.push(`/spot?address=${token.address}&pair=${token.pairAddress}`)
    } else {
      router.push(`/spot?address=${token.address}`)
    }
  }, [router])

  // Memoized column definitions
  const columns: ColumnDef<TokenMarketData>[] = useMemo(() => [
    {
      accessorKey: "name",
      header: "Coins",
      cell: ({ row }) => (
        <CoinCell
          logo={row.original.logo}
          name={row.original.name}
          symbol={row.original.symbol}
          address={row.original.address}
        />
      ),
    },
    {
      accessorKey: "price",
      header: "Price",
      cell: ({ row }) => (
        <div className="tabular-nums">{safePrice(row.original.price)}</div>
      ),
    },
    {
      accessorKey: "priceChange24h",
      header: "Price Change",
      cell: ({ row }) => (
        <PriceChangeCell priceChange={row.original.priceChange24h} />
      ),
    },
    {
      accessorKey: "volume24h",
      header: "Volume",
      cell: ({ row }) => (
        <div className="tabular-nums">{safeCurrency(row.original.volume24h)}</div>
      ),
    },
    {
      accessorKey: "volumeChange24h",
      header: "Volume Change",
      cell: ({ row }) => (
        <PriceChangeCell priceChange={row.original.volumeChange24h} />
      ),
    },
    {
      accessorKey: "marketCap",
      header: "MarketCap",
      cell: ({ row }) => (
        <div className="tabular-nums">{safeCurrency(row.original.marketCap)}</div>
      ),
    },
    {
      accessorKey: "liquidity",
      header: "Current Liquidity",
      cell: ({ row }) => (
        <div className="tabular-nums">{safeCurrency(row.original.liquidity)}</div>
      ),
    },
    {
      accessorKey: "swaps",
      header: "Swaps",
      cell: ({ row }) => (
        <div>{(row.original.swaps || 0).toLocaleString()}</div>
      ),
    },
    {
      accessorKey: "makers",
      header: "Makers",
      cell: ({ row }) => (
        <div>{(row.original.makers || 0).toLocaleString()}</div>
      ),
    },
    {
      accessorKey: "security",
      header: "Security",
      cell: ({ row }) => {
        const colorClass = getSecurityColor(row.original.security)
        return <ShieldCheck className={`h-5 w-5 ${colorClass}`} />
      },
    },
    {
      accessorKey: "age",
      header: "Age",
      cell: ({ row }) => (
        <div>{formatAge(row.original.age)}</div>
      ),
    },
    {
      accessorKey: "actions",
      header: "",
      cell: ({ row }) => <ActionCell token={row.original} />,
    },
  ], [])

  // Use external sorting if provided, otherwise use internal state
  const [internalSorting, setInternalSorting] = React.useState<SortingState>([])
  const sorting = externalSorting !== undefined ? externalSorting : internalSorting
  const setSorting = React.useCallback((updaterOrValue: SortingState | ((old: SortingState) => SortingState)) => {
    const handler = externalOnSortingChange || setInternalSorting
    if (typeof updaterOrValue === 'function') {
      handler(updaterOrValue(sorting))
    } else {
      handler(updaterOrValue)
    }
  }, [externalOnSortingChange, sorting])

  // Memoized table configuration
  const table = useReactTable<TokenMarketData>({
    data,
    columns,
    state: {
      sorting,
    },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  // Memoized event handlers
  const handleRefresh = useCallback(() => {
    onRefresh?.()
  }, [onRefresh])

  const formatLastUpdated = useCallback((timestamp: number) => {
    if (!timestamp) return ""
    const date = new Date(timestamp)
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date)
  }, [])

  // Show loading skeleton when loading
  if (isLoading && data.length === 0) {
    return <LoadingSkeleton />
  }

  return (
    <div className="w-full space-y-2 md:space-y-4">
      {/* Desktop Table */}
      <Card className="hidden md:block overflow-hidden">
        <ScrollArea className="h-[calc(100vh-230px)]">
          <Table className="relative">
            <TableHeader className="sticky top-0 z-10 bg-card border-b">
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    onClick={header.column.getToggleSortingHandler()}
                    className="bg-card2 cursor-pointer hover:bg-gray-800 transition-colors"
                  >
                    <div className="flex items-center">
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                      {header.column.getIsSorted() === "asc" && (
                        <ArrowUp className="ml-1 h-3 w-3" />
                      )}
                      {header.column.getIsSorted() === "desc" && (
                        <ArrowDown className="ml-1 h-3 w-3" />
                      )}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                className="hover:bg-gray-800 transition-colors cursor-pointer"
                onClick={() => handleRowClick({
                  symbol: row.original.symbol,
                  address: row.original.address,
                  pairAddress: row.original.primaryPair?.pairAddress
                })}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {/* Infinite scroll sentinel — triggers onLoadMore when visible inside the scroll area */}
        {onLoadMore && <div ref={desktopSentinelRef} className="h-px w-full" aria-hidden />}
        {isLoadingMore && (
          <div className="flex justify-center py-3 text-sm text-muted-foreground">
            Loading more tokens…
          </div>
        )}
        </ScrollArea>
      </Card>

      {/* Mobile Table */}
      <Card className="w-full md:hidden overflow-hidden">
        <ScrollArea className="h-[calc(100vh-200px)]">
          <Table className="relative">
            <TableHeader className="sticky top-0 z-10 bg-card2 border-b">
            <TableRow>
              <TableHead className="active:bg-gray-700 transition-colors">
                <div className="flex items-center gap-1">
                  <span
                    onClick={(e) => {
                      e.stopPropagation()
                      const currentSort = sorting.find(s => s.id === 'price')
                      setSorting([{
                        id: 'price',
                        desc: currentSort?.desc ? false : true
                      }])
                    }}
                    className="cursor-pointer hover:text-white flex items-center gap-0.5"
                  >
                    Price
                    {sorting.find(s => s.id === 'price')?.desc === false && (
                      <ArrowUp className="h-3 w-3 text-primary" />
                    )}
                    {sorting.find(s => s.id === 'price')?.desc === true && (
                      <ArrowDown className="h-3 w-3 text-primary" />
                    )}
                  </span>
                  <span className="text-gray-600">/</span>
                  <span
                    onClick={(e) => {
                      e.stopPropagation()
                      const currentSort = sorting.find(s => s.id === 'volume24h')
                      setSorting([{
                        id: 'volume24h',
                        desc: currentSort?.desc ? false : true
                      }])
                    }}
                    className="cursor-pointer hover:text-white flex items-center gap-0.5"
                  >
                    Volume
                    {sorting.find(s => s.id === 'volume24h')?.desc === false && (
                      <ArrowUp className="h-3 w-3 text-primary" />
                    )}
                    {sorting.find(s => s.id === 'volume24h')?.desc === true && (
                      <ArrowDown className="h-3 w-3 text-primary" />
                    )}
                  </span>
                </div>
              </TableHead>
              <TableHead className="text-right active:bg-gray-700 transition-colors">
                <div className="flex items-center justify-end gap-1">
                  <span
                    onClick={(e) => {
                      e.stopPropagation()
                      const currentSort = sorting.find(s => s.id === 'marketCap')
                      setSorting([{
                        id: 'marketCap',
                        desc: currentSort?.desc ? false : true
                      }])
                    }}
                    className="cursor-pointer hover:text-white flex items-center gap-0.5"
                  >
                    Market Cap
                    {sorting.find(s => s.id === 'marketCap')?.desc === false && (
                      <ArrowUp className="h-3 w-3 text-primary" />
                    )}
                    {sorting.find(s => s.id === 'marketCap')?.desc === true && (
                      <ArrowDown className="h-3 w-3 text-primary" />
                    )}
                  </span>
                  <span className="text-gray-600">/</span>
                  <span
                    onClick={(e) => {
                      e.stopPropagation()
                      const currentSort = sorting.find(s => s.id === 'priceChange24h')
                      setSorting([{
                        id: 'priceChange24h',
                        desc: currentSort?.desc ? false : true
                      }])
                    }}
                    className="cursor-pointer hover:text-white flex items-center gap-0.5"
                  >
                    24H Change
                    {sorting.find(s => s.id === 'priceChange24h')?.desc === false && (
                      <ArrowUp className="h-3 w-3 text-primary" />
                    )}
                    {sorting.find(s => s.id === 'priceChange24h')?.desc === true && (
                      <ArrowDown className="h-3 w-3 text-primary" />
                    )}
                  </span>
                </div>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => {
              const item = row.original
              return (
                <TableRow
                  key={row.id}
                  className="hover:bg-muted/50 transition-colors cursor-pointer"
                  onClick={() => handleRowClick({
                    symbol: item.symbol,
                    address: item.address,
                    pairAddress: item.primaryPair?.pairAddress
                  })}
                >
                  <TableCell>
                    <div className="flex items-center space-x-2">
                      {(() => {
                        const knownIcon = getCoinIcon(item.symbol, { address: item.address })
                        const shouldUseImg = item.logo || knownIcon
                        if (!shouldUseImg) {
                          return <TokenIdenticon symbol={item.symbol} address={item.address} />
                        }
                        return (
                          <img
                            src={item.logo || knownIcon}
                            alt={item.name}
                            className="h-8 w-8 rounded-full"
                            onError={(e) => {
                              // On error, replace with identicon by re-rendering
                              const img = e.target as HTMLImageElement
                              img.style.display = 'none'
                            }}
                          />
                        )
                      })()}
                      <div className="flex flex-col gap-[2px]">
                        <span className="text-sm font-medium">{item.name}</span>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="tabular-nums font-medium text-white">
                            {safePrice(item.price)}
                          </span>
                          <span className="text-muted-foreground">
                            Vol {safeCurrency(item.volume24h)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-col items-end gap-1">
                      <div className="flex items-center justify-end gap-2">
                        <div className="font-medium tabular-nums">{safeCurrency(item.marketCap)}</div>
                        <div className={`rounded-md px-2 text-xs font-medium ${
                          (item.priceChange24h ?? 0) >= 0 ? 'text-green-500' : 'text-red-500'
                        }`}>
                          {safePercentage(item.priceChange24h, 2)}
                        </div>
                      </div>
                      <div className="flex justify-end items-center gap-1 text-[9px]">
                        <div className="rounded border px-1 py-0.5">
                          <span className="text-muted-foreground">LIQ:</span>{" "}
                          {safeCurrency(item.liquidity)}
                        </div>
                        <div className="rounded border px-1 py-0.5 flex gap-1">
                          <span className="text-muted-foreground">SEC:</span>{" "}
                          <Shield className={`h-3 w-3 ${getSecurityColor(item.security)}`} />
                        </div>
                        <QuickBuyButton token={item} compact />
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        {onLoadMore && <div ref={mobileSentinelRef} className="h-px w-full" aria-hidden />}
        {isLoadingMore && (
          <div className="flex justify-center py-3 text-sm text-muted-foreground">
            Loading more tokens…
          </div>
        )}
        </ScrollArea>
      </Card>
    </div>
  )
})

MarketTable.displayName = 'MarketTable';

export default MarketTable
