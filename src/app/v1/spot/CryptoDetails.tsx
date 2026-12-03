"use client"

import React, { useState, memo } from "react"
import dynamic from "next/dynamic"

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Skeleton } from "@/components/ui/skeleton"

// Lazy load heavy chart components
const TradingViewChart = dynamic(() => import("./TradingViewChart").then(mod => ({ default: mod.TradingViewChart })), {
  loading: () => <Skeleton className="h-[48vh] w-full" />,
  ssr: false
})

const DepthChart = dynamic(() => import("@/components/DepthChart").then(mod => ({ default: mod.DepthChart })), {
  loading: () => <Skeleton className="h-[48vh] w-full" />,
  ssr: false
})

interface CryptoDetailsProps {
  symbol: string
  tokenAddress: string
  pairAddress?: string
}

const CryptoDetails: React.FC<CryptoDetailsProps> = memo(({ symbol, tokenAddress, pairAddress }) => {
  const [activeTab, setActiveTab] = useState("chart")

  return (
    <div className="h-full w-full">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="rounded-lg bg-card2 ">
          <TabsTrigger value="chart">Chart</TabsTrigger>
          <TabsTrigger value="depth">Depth</TabsTrigger>
        </TabsList>

        {/* Use CSS visibility instead of unmounting to preserve TradingView state */}
        <div className={activeTab === "chart" ? "block" : "hidden"}>
          <TradingViewChart symbol={symbol.toUpperCase()} tokenAddress={tokenAddress} pairAddress={pairAddress} />
        </div>
        <div className={activeTab === "depth" ? "block" : "hidden"}>
          <div className="w-100 -mx-6 sm:-mx-4" style={{ height: "calc(48vh)" }}>
            <DepthChart symbol={typeof symbol === 'string' ? symbol : 'MON'} />
          </div>
        </div>
      </Tabs>
    </div>
  )
})

CryptoDetails.displayName = "CryptoDetails"

export default CryptoDetails
