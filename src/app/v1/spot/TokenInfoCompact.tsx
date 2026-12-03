"use client"

import { useMemo } from "react"
import { observer } from "mobx-react-lite"
import { Users, ExternalLink, Copy, Info } from "lucide-react"
import { selectedCoinStore } from "@/stores/selectedCoinStore"
import { cn } from "@/lib/utils"

/**
 * Compact Token Info - Displayed as separate card below BuySellForm
 * Shows key token security and holder metrics
 */
const TokenInfoCompact = observer(() => {
  const coin = selectedCoinStore.selectedCoin

  // Mock data - TODO: Replace with real API data
  const tokenInfo = useMemo(() => ({
    top10HoldersPercent: 88.79,
    devHoldingsPercent: 0,
    freezeAuth: false,
    mintAuth: false,
    dexPaid: false,
    devAddress: coin?.address ? `${coin.address.slice(0, 6)}...${coin.address.slice(-4)}` : null,
    fullDevAddress: coin?.address || null,
  }), [coin])

  const copyAddress = () => {
    if (tokenInfo.fullDevAddress) {
      navigator.clipboard.writeText(tokenInfo.fullDevAddress)
    }
  }

  if (!coin) return null

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Info className="w-3 h-3" />
        <span>Token Info</span>
      </div>

      {/* Row 1: Holder Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="flex items-center gap-1.5">
          <Users className="w-3 h-3 text-red-400" />
          <span className={cn(
            "text-xs font-medium",
            tokenInfo.top10HoldersPercent > 50 ? "text-red-400" : "text-green-400"
          )}>
            {tokenInfo.top10HoldersPercent}%
          </span>
          <span className="text-[10px] text-muted-foreground">Top 10 H.</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={cn(
            "text-xs font-medium",
            tokenInfo.devHoldingsPercent > 5 ? "text-yellow-400" : "text-green-400"
          )}>
            {tokenInfo.devHoldingsPercent}%
          </span>
          <span className="text-[10px] text-muted-foreground">Dev H.</span>
        </div>
      </div>

      {/* Row 2: Auth Status */}
      <div className="grid grid-cols-3 gap-2">
        <div className="text-center rounded-lg bg-card3 py-1.5">
          <span className={cn(
            "text-xs font-medium block",
            tokenInfo.freezeAuth ? "text-red-400" : "text-green-400"
          )}>
            {tokenInfo.freezeAuth ? "Yes" : "No"}
          </span>
          <span className="text-[10px] text-muted-foreground">Freeze Auth</span>
        </div>
        <div className="text-center rounded-lg bg-card3 py-1.5">
          <span className={cn(
            "text-xs font-medium block",
            tokenInfo.mintAuth ? "text-red-400" : "text-green-400"
          )}>
            {tokenInfo.mintAuth ? "Yes" : "No"}
          </span>
          <span className="text-[10px] text-muted-foreground">Mint Auth</span>
        </div>
        <div className="text-center rounded-lg bg-card3 py-1.5">
          <span className={cn(
            "text-xs font-medium block",
            tokenInfo.dexPaid ? "text-green-400" : "text-yellow-400"
          )}>
            {tokenInfo.dexPaid ? "Paid" : "Unpaid"}
          </span>
          <span className="text-[10px] text-muted-foreground">Dex</span>
        </div>
      </div>

      {/* Row 3: Contract Address */}
      {tokenInfo.devAddress && (
        <div className="flex items-center justify-between pt-2 border-t border-border/30">
          <span className="text-[10px] text-muted-foreground">Contract</span>
          <div className="flex items-center gap-1">
            <span className="text-xs font-mono">{tokenInfo.devAddress}</span>
            <button
              onClick={copyAddress}
              className="p-1 hover:bg-white/10 rounded transition-colors"
              title="Copy address"
            >
              <Copy className="w-3 h-3 text-muted-foreground" />
            </button>
            <a
              href={`https://monadexplorer.com/address/${tokenInfo.fullDevAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1 hover:bg-white/10 rounded transition-colors"
              title="View on explorer"
            >
              <ExternalLink className="w-3 h-3 text-muted-foreground" />
            </a>
          </div>
        </div>
      )}
    </div>
  )
})

export default TokenInfoCompact
