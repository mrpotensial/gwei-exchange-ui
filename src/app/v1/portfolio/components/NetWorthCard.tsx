"use client"

import { useState, useEffect } from "react"
import { observer } from "mobx-react-lite"
import { Eye, EyeOff, TrendingUp, TrendingDown, ChevronRight } from "lucide-react"
import { formatEther } from "viem"
import { useWallets } from "@/providers/wallet-provider"
import { useTokenPrice } from "@/hooks/use-token-price"
import { useTokenBalances } from "@/hooks/api/useTokenBalances"
import networkStore from "@/stores/networkStore"
import { networks } from "@/config/network"
import { Address } from "viem"
import { cn } from "@/lib/utils"

const NetWorthCard = observer(() => {
  const [isHidden, setIsHidden] = useState(false)
  const { state } = useWallets()
  const { selectedAccount } = state
  const { ethPrice } = useTokenPrice()
  const currentNetwork = networkStore.currentNetwork
  const networkConfig = networks[currentNetwork]

  // Fetch real balances
  const { data: balanceData, isLoading } = useTokenBalances({
    address: selectedAccount?.address as Address | undefined,
    network: currentNetwork,
  })

  // Calculate total portfolio value
  const totalUsdValue = balanceData?.totalUsdValue || 0

  // Native token balance
  const nativeBalance = selectedAccount?.balance
    ? parseFloat(formatEther(selectedAccount.balance))
    : 0
  const nativeUsdValue = nativeBalance * (ethPrice || 0)

  // Fetch real PnL data from backend
  const [pnlData, setPnlData] = useState<{ totalPnl: number; totalPnlPercent: number }>({ totalPnl: 0, totalPnlPercent: 0 })

  useEffect(() => {
    if (!selectedAccount?.address) return
    const fetchPnl = async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://api.gwei.exchange"
        const res = await fetch(`${apiUrl}/api/positions/${selectedAccount.address}/summary`)
        const data = await res.json()
        if (data.success && data.data) {
          setPnlData({
            totalPnl: parseFloat(data.data.totalPnl || '0'),
            totalPnlPercent: parseFloat(data.data.totalPnlPercentage || '0'),
          })
        }
      } catch {
        // Silent — keeps default 0 values
      }
    }
    fetchPnl()
  }, [selectedAccount?.address])

  const holdingsPnl = pnlData.totalPnl
  const holdingsPnlPercent = pnlData.totalPnlPercent

  // MON holdings from balances
  const monHoldings = balanceData?.balances?.find(b => b.symbol === 'MON')
  const monBalance = monHoldings ? parseFloat(monHoldings.formatted) : nativeBalance

  return (
    <div className="relative overflow-hidden rounded-xl border border-border/50 bg-card2 p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-muted-foreground">Net Worth</span>
        <button
          onClick={() => setIsHidden(!isHidden)}
          className="p-1 rounded-md hover:bg-white/10 transition-colors"
        >
          {isHidden ? (
            <EyeOff className="h-4 w-4 text-muted-foreground" />
          ) : (
            <Eye className="h-4 w-4 text-muted-foreground" />
          )}
        </button>
      </div>

      {/* Main Value */}
      <div className="mb-4">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-bold">
            {isHidden ? "••••••" : `$${totalUsdValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          </span>
          <span className="text-sm text-muted-foreground">
            {isHidden ? "••••" : `${monBalance.toFixed(2)} ${networkConfig.unit}`}
          </span>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-4">
        {/* Holdings PnL */}
        <div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
            <span>Holdings PnL</span>
            <ChevronRight className="h-3 w-3" />
          </div>
          <div className="flex items-center gap-1">
            <span className={cn(
              "text-lg font-semibold",
              holdingsPnl >= 0 ? "text-green-500" : "text-red-500"
            )}>
              {isHidden ? "••••" : `$${Math.abs(holdingsPnl).toFixed(2)}`}
            </span>
            {holdingsPnl !== 0 && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-green-500/20 text-green-500">
                New
              </span>
            )}
          </div>
        </div>

        {/* MON Holdings */}
        <div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
            <img
              src="https://s2.coinmarketcap.com/static/img/coins/64x64/30495.png"
              alt="MON"
              className="h-3 w-3 rounded-full"
            />
            <span>{networkConfig.unit} Holdings</span>
          </div>
          <span className="text-lg font-semibold">
            {isHidden ? "••••" : monBalance.toFixed(2)}
          </span>
        </div>

        {/* MON Staked */}
        <div className="col-span-2">
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
            <img
              src="https://s2.coinmarketcap.com/static/img/coins/64x64/30495.png"
              alt="MON"
              className="h-3 w-3 rounded-full"
            />
            <span>{networkConfig.unit} Staked</span>
          </div>
          <span className="text-sm text-muted-foreground italic">
            Coming Soon
          </span>
        </div>
      </div>

      {/* Decorative Image - Similar to Jupiter's cat mascot */}
      <div className="absolute bottom-0 right-0 w-32 h-32 opacity-80 pointer-events-none">
        <img
          src="https://s2.coinmarketcap.com/static/img/coins/200x200/30495.png"
          alt="Monad"
          className="w-full h-full object-contain opacity-30"
        />
      </div>
    </div>
  )
})

export default NetWorthCard
