"use client"

import { Suspense } from "react"

import MarketContent from "./MarketContent"
import MarketTableSkeleton from "./MarketTableSkeleton"

export default function MarketTableWrapper() {
  return (
    <Suspense fallback={<MarketTableSkeleton />}>
      <MarketContent />
    </Suspense>
  )
}
