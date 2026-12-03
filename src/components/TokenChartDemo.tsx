"use client"

import { useState } from "react"
import { MONAD_TOKENS } from "@/config/tokens"
import { TradingViewChart } from "@/app/v1/spot/TradingViewChart"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getCurrentPrice } from "@/utils/dummyPriceData"

export function TokenChartDemo() {
  const [selectedToken, setSelectedToken] = useState("MON")

  const tokenList = Object.keys(MONAD_TOKENS)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Token Chart Demo - Realistic Dummy Data</CardTitle>
          <p className="text-sm text-muted-foreground">
            Each token has realistic price data with unique volatility patterns
          </p>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap gap-2">
            {tokenList.map((token) => (
              <Button
                key={token}
                variant={selectedToken === token ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedToken(token)}
                className="text-xs"
              >
                {token} - ${getCurrentPrice(token).toFixed(4)}
              </Button>
            ))}
          </div>
          
          <div className="rounded-lg border bg-card">
            <div className="p-4 border-b">
              <h3 className="font-semibold">{MONAD_TOKENS[selectedToken as keyof typeof MONAD_TOKENS]?.name} ({selectedToken})</h3>
              <p className="text-sm text-muted-foreground">
                Current Price: ${getCurrentPrice(selectedToken).toFixed(6)}
              </p>
            </div>
            
            <div style={{ height: '500px' }}>
              <TradingViewChart symbol={selectedToken} />
            </div>
          </div>
          
          <div className="mt-4 text-xs text-muted-foreground space-y-1">
            <p><strong>Features:</strong></p>
            <ul className="list-disc list-inside space-y-1">
              <li>Realistic price patterns for each token type</li>
              <li>Stablecoins (USDC, USDT, monUSD) have low volatility ~0.2%</li>
              <li>Meme tokens (YAKI, CHOG, DAK) have high volatility ~12-15%</li>
              <li>MON/WMON have moderate volatility ~8%</li>
              <li>LST tokens (aprMON) have lower volatility ~6%</li>
              <li>Volume correlates with price movements</li>
              <li>All data generated from your token configuration</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}