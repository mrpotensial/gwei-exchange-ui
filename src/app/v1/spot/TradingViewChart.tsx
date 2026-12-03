"use client"

import { useState, useEffect } from "react"
import dynamic from "next/dynamic"
import Script from "next/script"
import {
  ChartingLibraryWidgetOptions,
  ResolutionString,
} from "@/../public/static/charting_library/charting_library"

const TVChartContainer = dynamic(
  () =>
    import("@/components/tradingview/TVChartContainer").then(
      (mod) => mod.TVChartContainer
    ),
  { ssr: false }
)

interface TradingViewChartProps {
  symbol?: string;
  tokenAddress?: string;
  pairAddress?: string;
}

const defaultWidgetProps: Partial<ChartingLibraryWidgetOptions> = {
  interval: "1D" as ResolutionString,
  library_path: "/static/charting_library/",
  locale: "en",
  charts_storage_url: "https://saveload.tradingview.com",
  charts_storage_api_version: "1.1",
  client_id: "tradingview.com",
  user_id: "public_user_id",
  fullscreen: false,
  autosize: true,
}

export function TradingViewChart({ symbol = "MON", tokenAddress, pairAddress }: TradingViewChartProps) {
  const [isScriptReady, setIsScriptReady] = useState(false)

  // Check if Datafeeds is already available (script might already be loaded)
  useEffect(() => {
    if (typeof window !== "undefined" && (window as any).Datafeeds) {
      setIsScriptReady(true)
    }
  }, [])

  // Encode token address and pair address into symbol for datafeed
  // If pairAddress is available (from market API primaryPair), use it directly
  // Otherwise, fall back to token address (will need lookup on backend)
  // Format: SYMBOL|TOKEN_ADDRESS|PAIR_ADDRESS (e.g., "MON|0x760AfE86...|0xc0ce32...")
  //     OR: SYMBOL|TOKEN_ADDRESS (e.g., "MON|0x760AfE86...") - legacy format
  const chartSymbol = pairAddress
    ? `${symbol}|${tokenAddress}|${pairAddress}`
    : tokenAddress
    ? `${symbol}|${tokenAddress}`
    : symbol

  return (
    <>
      <Script
        src="/static/datafeeds/udf/dist/bundle.js"
        strategy="afterInteractive"
        onLoad={() => setIsScriptReady(true)}
        onReady={() => setIsScriptReady(true)}
      />
      {isScriptReady && <TVChartContainer {...defaultWidgetProps} symbol={chartSymbol} />}
    </>
  )
}
