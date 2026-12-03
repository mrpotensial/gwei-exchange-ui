"use client"

import React, { useMemo, useCallback, memo } from "react"
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
} from "@tanstack/react-table"
import { ArrowDown, ArrowUp, Copy, Check } from "lucide-react"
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

import { LendingMarketData } from "@/types/lending";
import { getCoinIcon } from '@/utils/portfolioData';
import { TokenImage } from '@/components/ui/token-image';

// Props for the component
interface LendingMarketTableProps {
  data: LendingMarketData[]
  isLoading?: boolean
  onRefresh?: () => void
  lastUpdated?: Date | null
}

// Configuration constants extracted outside component
const TABLE_CONFIG = {
  SKELETON_ROWS: 5,
  MOBILE_COLUMNS: ["Coins / Total Supply", "Supply APY / Borrow APY"],
  APY_COLORS: {
    supply: "text-blue-500",
    borrow: "text-green-500",
    high: "text-yellow-500",
  },
} as const

// Memoized cell components
const CoinCell = memo(({ logo, name, symbol, address }: { logo: string; name: string; symbol: string; address?: string }) => {
  const [copied, setCopied] = useState(false)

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

  return (
    <div className="flex items-center space-x-2">
      <TokenImage
        src={logo}
        symbol={symbol}
        address={address}
        size={32}
      />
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


const APYCell = memo(({ apy, type }: { apy: string; type: 'supply' | 'borrow' }) => {
  const colorClass = type === 'supply' ? TABLE_CONFIG.APY_COLORS.supply : TABLE_CONFIG.APY_COLORS.borrow
  return (
    <span className={`font-semibold ${colorClass}`}>
      {apy}
    </span>
  )
})

APYCell.displayName = 'APYCell'

const UtilizationCell = memo(({ utilization }: { utilization: string }) => {
  const percentage = parseFloat(utilization.replace('%', ''))
  const colorClass = percentage > 80 ? TABLE_CONFIG.APY_COLORS.high : 'text-muted-foreground'
  return (
    <span className={colorClass}>
      {utilization}
    </span>
  )
})

UtilizationCell.displayName = 'UtilizationCell'

const ActionCell = memo(() => (
  <div className="flex gap-2">
    <Button
      size="sm"
      variant="primaryOutline"
    >
      Supply
    </Button>
    <Button
      size="sm"
      variant="successOutline"
    >
      Borrow
    </Button>
  </div>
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
          <Skeleton className="h-8 w-32" />
        </div>
      ))}
    </div>
  </Card>
))

LoadingSkeleton.displayName = 'LoadingSkeleton'

const LendingMarketTable: React.FC<LendingMarketTableProps> = observer(({
  data,
  isLoading = false,
  onRefresh,
  lastUpdated
}) => {
  const router = useRouter()

  // Memoized column definitions
  const columns: ColumnDef<LendingMarketData>[] = useMemo(() => [
    {
      accessorKey: "name",
      header: "Asset",
      cell: ({ row }) => (
        <CoinCell logo={row.original.logo} name={row.original.name} symbol={row.original.symbol} address={row.original.address} />
      ),
    },
    {
      accessorKey: "totalSupply",
      header: "Total Supply",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.totalSupply}</span>
      ),
    },
    {
      accessorKey: "totalBorrow",
      header: "Total Borrow",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.totalBorrow}</span>
      ),
    },
    {
      accessorKey: "supplyAPY",
      header: "Supply APY",
      cell: ({ row }) => (
        <APYCell apy={row.original.supplyAPY} type="supply" />
      ),
    },
    {
      accessorKey: "borrowAPY",
      header: "Borrow APY",
      cell: ({ row }) => (
        <APYCell apy={row.original.borrowAPY} type="borrow" />
      ),
    },
    {
      accessorKey: "utilization",
      header: "Utilization",
      cell: ({ row }) => (
        <UtilizationCell utilization={row.original.utilization} />
      ),
    },
    {
      accessorKey: "liquidationLTV",
      header: "Liquidation LTV",
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.liquidationLTV}</span>
      ),
    },
    {
      accessorKey: "collateralFactor",
      header: "Collateral Factor",
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.collateralFactor}</span>
      ),
    },
    {
      accessorKey: "actions",
      header: "",
      cell: () => <ActionCell />,
    },
  ], [])

  // State for sorting
  const [sorting, setSorting] = React.useState<SortingState>([])

  // Memoized table configuration
  const table = useReactTable<LendingMarketData>({
    data,
    columns,
    state: {
      sorting,
    },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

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
                className="group cursor-pointer hover:bg-gray-800 transition-colors"
                onClick={() => router.push(`/lend-market/${row.original.address}`)}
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
        </ScrollArea>
      </Card>

      {/* Mobile Table */}
      <Card className="w-full md:hidden overflow-hidden">
        <ScrollArea className="h-[calc(100vh-200px)]">
          <Table className="relative">
            <TableHeader className="sticky top-0 z-10 bg-card2 border-b">
            <TableRow>
              {TABLE_CONFIG.MOBILE_COLUMNS.map((column) => (
                <TableHead key={column} className={column.includes('Supply APY') ? 'text-right' : ''}>
                  {column}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((item, index) => (
              <TableRow
                key={`${item.name}-${index}`}
                className="cursor-pointer hover:bg-gray-800"
                onClick={() => router.push(`/lend-market/${item.address}`)}
              >
                <TableCell>
                  <div className="flex items-center space-x-2">
                    <TokenImage
                      src={item.logo}
                      symbol={item.symbol}
                      address={item.address}
                      size={32}
                    />

                    <div className="flex flex-col gap-[2px]">
                      <span className="text-sm font-medium">{item.name}</span>

                      <div className="text-xs text-muted-foreground">{item.totalSupply}</div>
                    </div>


                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center justify-end gap-2">
                      <div className="flex flex-row gap-[2px]">
                        <div className="text-xs text-blue-500 font-semibold">
                          Supp: {item.supplyAPY}
                        </div>
                        /
                        <div className="text-xs text-green-500 font-semibold">
                          Borr: {item.borrowAPY}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end gap-1 text-[9px]">
                      <div className="rounded border px-1 py-0.5">
                        <span className="text-muted-foreground">UTIL:</span>{" "}
                        {item.utilization}
                      </div>
                      <div className="rounded border px-1 py-0.5">
                        <span className="text-muted-foreground">LTV:</span>{" "}
                        {item.liquidationLTV}
                      </div>
                    </div>

                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </ScrollArea>
      </Card>
    </div>
  )
})

LendingMarketTable.displayName = "LendingMarketTable"

export default LendingMarketTable
