"use client"

import { observer } from "mobx-react-lite"
import { useState, useEffect, useMemo, useCallback } from "react"
import { lendingStore } from "@/stores/lendingStore"
import { selectedCoinStore } from "@/stores/selectedCoinStore"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatNumberWithCommas } from "@/utils/numberFormat"
import { useLending } from "@/hooks/useLending"
import { useWallets } from "@/providers/wallet-provider"
import { Address, formatUnits } from "viem"
import { LENDING_RESERVES, getLendingReserveByAddress } from "@/config/lending"
import { InterestRateMode, LendingMarketData } from "@/types/lending"
import { Loader2, CheckCircle, XCircle, ExternalLink, AlertTriangle } from "lucide-react"
import { cn } from "@/lib/utils"

interface LendingBorrowingProps {
  onTransactionSuccess?: () => void
}

const LendingBorrowingComponent = observer(({ onTransactionSuccess }: LendingBorrowingProps) => {
  const [activeTab, setActiveTab] = useState<"lend" | "borrow">("lend")
  const [actionType, setActionType] = useState<"supply" | "withdraw" | "borrow" | "repay">("supply")
  const [amount, setAmount] = useState<string>("")
  const [percentage, setPercentage] = useState<number>(0)
  const [walletBalance, setWalletBalance] = useState<string>("0")
  const [suppliedBalance, setSuppliedBalance] = useState<string>("0")
  const [borrowedBalance, setBorrowedBalance] = useState<string>("0")

  const { state } = useWallets()
  const { selectedAccount } = state
  const walletAddress = selectedAccount?.address

  const {
    userPosition,
    txStatus,
    supply,
    withdraw,
    borrow,
    repay,
    refreshPosition,
    getTokenBalance,
    getSuppliedBalance,
    getBorrowedBalance,
    isConnected,
  } = useLending()

  // Get selected asset from store
  const selectedAddress = selectedCoinStore.selectedCoin?.address || ""
  const selectedSymbol = selectedCoinStore.selectedCoin?.symbol || ""

  // Find the market data for selected asset - prefer address match
  const marketData = useMemo(() => {
    // Try address first (more reliable, avoids symbol collision)
    if (selectedAddress && selectedAddress !== '0x0000000000000000000000000000000000000000') {
      const byAddress = lendingStore.lendingData.find(
        (m) => m.address.toLowerCase() === selectedAddress.toLowerCase()
      )
      if (byAddress) return byAddress
    }
    // Fallback to symbol match
    return lendingStore.lendingData.find(
      (m) => m.symbol === selectedSymbol || m.symbol.includes(selectedSymbol)
    )
  }, [selectedAddress, selectedSymbol, lendingStore.lendingData])

  // Find the reserve config - try address from marketData first, then from selectedCoin
  const reserve = useMemo(() => {
    if (marketData?.address) {
      return getLendingReserveByAddress(marketData.address as Address)
    }
    // Fallback: try to find reserve directly from selectedAddress
    if (selectedAddress && selectedAddress !== '0x0000000000000000000000000000000000000000') {
      return getLendingReserveByAddress(selectedAddress as Address)
    }
    return null
  }, [marketData, selectedAddress])

  // Update action type when tab changes
  useEffect(() => {
    if (activeTab === "lend") {
      setActionType("supply")
    } else {
      setActionType("borrow")
    }
  }, [activeTab])

  // Fetch balances when asset changes
  useEffect(() => {
    if (!walletAddress || !reserve) return

    const fetchBalances = async () => {
      try {
        const [tokenBal, suppliedBal, borrowedBal] = await Promise.all([
          getTokenBalance(reserve.address),
          getSuppliedBalance(reserve.address),
          getBorrowedBalance(reserve.address),
        ])

        setWalletBalance(formatUnits(tokenBal, reserve.decimals))
        setSuppliedBalance(formatUnits(suppliedBal, reserve.decimals))
        setBorrowedBalance(formatUnits(borrowedBal, reserve.decimals))
      } catch (error) {
        console.error("Error fetching balances:", error)
      }
    }

    fetchBalances()
    // Also refresh user position
    refreshPosition()
  }, [walletAddress, reserve, getTokenBalance, getSuppliedBalance, getBorrowedBalance, refreshPosition])

  // Calculate max available based on action type
  const getMaxAvailable = useMemo(() => {
    if (!reserve) return 0

    switch (actionType) {
      case "supply":
        return parseFloat(walletBalance) || 0
      case "withdraw":
        return parseFloat(suppliedBalance) || 0
      case "borrow":
        // Use available borrows from user position
        if (userPosition?.availableBorrowsBase) {
          // Convert from USD (8 decimals) to token amount
          const priceUSD = Number(reserve.oraclePrice || 0n) / 1e8
          if (priceUSD > 0) {
            const availableUSD = Number(userPosition.availableBorrowsBase) / 1e8
            return availableUSD / priceUSD
          }
        }
        return 0
      case "repay":
        // Min of wallet balance and borrowed amount
        const borrowed = parseFloat(borrowedBalance) || 0
        const wallet = parseFloat(walletBalance) || 0
        return Math.min(borrowed, wallet)
      default:
        return 0
    }
  }, [actionType, walletBalance, suppliedBalance, borrowedBalance, userPosition, reserve])

  // Handle action toggle
  const handleActionToggle = (value: "supply" | "withdraw" | "borrow" | "repay") => {
    setActionType(value)
    setAmount("")
    setPercentage(0)
  }

  // Handle amount change
  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    if (value === "" || /^\d*\.?\d*$/.test(value)) {
      setAmount(value)

      const inputAmount = parseFloat(value) || 0
      const maxAvailable = getMaxAvailable
      const newPercentage = maxAvailable > 0
        ? Math.min(100, (inputAmount / maxAvailable) * 100)
        : 0
      setPercentage(newPercentage)
    }
  }

  // Handle percentage change
  const handlePercentageChange = (value: number[]) => {
    const newPercentage = value[0]
    setPercentage(newPercentage)

    const maxAvailable = getMaxAvailable
    const newAmount = (maxAvailable * newPercentage) / 100
    setAmount(newAmount > 0 ? newAmount.toFixed(6) : "")
  }

  // Handle submit
  const handleSubmit = async () => {
    if (!reserve || !amount || parseFloat(amount) <= 0) return

    let success = false

    switch (actionType) {
      case "supply":
        success = await supply(reserve.address, amount)
        break
      case "withdraw":
        success = await withdraw(reserve.address, percentage === 100 ? "max" : amount)
        break
      case "borrow":
        success = await borrow(reserve.address, amount, InterestRateMode.VARIABLE)
        break
      case "repay":
        success = await repay(reserve.address, percentage === 100 ? "max" : amount, InterestRateMode.VARIABLE)
        break
    }

    if (success) {
      setAmount("")
      setPercentage(0)
      // Refresh balances
      if (reserve) {
        const [tokenBal, suppliedBal, borrowedBal] = await Promise.all([
          getTokenBalance(reserve.address),
          getSuppliedBalance(reserve.address),
          getBorrowedBalance(reserve.address),
        ])
        setWalletBalance(formatUnits(tokenBal, reserve.decimals))
        setSuppliedBalance(formatUnits(suppliedBal, reserve.decimals))
        setBorrowedBalance(formatUnits(borrowedBal, reserve.decimals))
      }

      // Signal parent to refresh chart data
      onTransactionSuccess?.()
    }
  }

  // Reset amount and percentage when selected asset changes
  useEffect(() => {
    setAmount("")
    setPercentage(0)
  }, [selectedAddress, selectedSymbol])

  // Format health factor
  const formatHealthFactor = (hf: bigint | undefined): string => {
    if (!hf) return "\u221E"
    const value = Number(hf) / 1e18
    if (value > 1000) return "\u221E"
    return value.toFixed(2)
  }

  // Get health factor color
  const getHealthFactorColor = (hf: bigint | undefined): string => {
    if (!hf) return "text-green-500"
    const value = Number(hf) / 1e18
    if (value >= 2) return "text-green-500"
    if (value >= 1.5) return "text-yellow-500"
    if (value >= 1) return "text-orange-500"
    return "text-red-500"
  }

  // Transaction status UI
  const renderTxStatus = () => {
    if (txStatus.status === "idle") return null

    return (
      <div className={cn(
        "flex items-center gap-2 p-3 rounded-lg text-sm",
        txStatus.status === "approving" && "bg-blue-500/10 text-blue-500",
        txStatus.status === "pending" && "bg-yellow-500/10 text-yellow-500",
        txStatus.status === "success" && "bg-green-500/10 text-green-500",
        txStatus.status === "error" && "bg-red-500/10 text-red-500",
      )}>
        {txStatus.status === "approving" && (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Approving token...</span>
          </>
        )}
        {txStatus.status === "pending" && (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Transaction pending...</span>
          </>
        )}
        {txStatus.status === "success" && (
          <>
            <CheckCircle className="w-4 h-4" />
            <span>Transaction successful!</span>
            {txStatus.hash && (
              <a
                href={`https://monadscan.com/tx/${txStatus.hash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </>
        )}
        {txStatus.status === "error" && (
          <>
            <XCircle className="w-4 h-4" />
            <span className="truncate">{txStatus.error || "Transaction failed"}</span>
          </>
        )}
      </div>
    )
  }

  // Detect conflicting positions for current token
  const hasConflict = useMemo(() => {
    if (actionType === "supply" && parseFloat(borrowedBalance) > 0) {
      return "You are currently borrowing this token. Repay your debt before supplying."
    }
    if (actionType === "borrow" && parseFloat(suppliedBalance) > 0) {
      return "You are currently supplying this token. Withdraw your supply before borrowing."
    }
    return null
  }, [actionType, suppliedBalance, borrowedBalance])

  const isLoading = txStatus.status === "approving" || txStatus.status === "pending"

  return (
    <div className="rounded-lg bg-card2 p-2 sm:p-4 space-y-4">
      {/* Tab Toggle */}
      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as "lend" | "borrow")}>
        <TabsList className="flex rounded-lg bg-card3 p-1">
          <TabsTrigger value="lend" className="w-1/2 rounded-lg py-2 text-sm data-[state=active]:bg-white data-[state=active]:text-background">
            Lend
          </TabsTrigger>
          <TabsTrigger value="borrow" className="w-1/2 rounded-lg py-2 text-sm data-[state=active]:bg-white data-[state=active]:text-background">
            Borrow
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Action Type Selector */}
      <div className="space-y-2">
        <Label>{activeTab === "lend" ? "Supply/Withdraw" : "Borrow/Repay"}</Label>
        <Select
          value={actionType}
          onValueChange={(v) => handleActionToggle(v as typeof actionType)}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select action" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={activeTab === "lend" ? "supply" : "borrow"}>
              {activeTab === "lend" ? "Supply" : "Borrow"}
            </SelectItem>
            <SelectItem value={activeTab === "lend" ? "withdraw" : "repay"}>
              {activeTab === "lend" ? "Withdraw" : "Repay"}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Amount Input */}
      <div className="space-y-2">
        <div className="flex justify-between">
          <Label>Amount</Label>
          <button
            onClick={() => handlePercentageChange([100])}
            className="text-xs text-yellow-500 hover:underline"
          >
            Max: {formatNumberWithCommas(getMaxAvailable.toFixed(4))}
          </button>
        </div>
        <div className="relative">
          <Input
            type="text"
            value={amount}
            onChange={handleAmountChange}
            placeholder="0.00"
            className="pr-16"
            disabled={isLoading}
          />
          <span className="absolute right-3 top-2.5 text-sm text-muted-foreground">
            {reserve?.symbol || selectedSymbol || ""}
          </span>
        </div>
      </div>

      {/* Percentage Slider */}
      <div className="space-y-2 mb-4">
        <Label>Percentage</Label>
        <Slider
          value={[percentage]}
          onValueChange={handlePercentageChange}
          max={100}
          step={1}
          disabled={isLoading}
        />
      </div>

      {/* Transaction Status */}
      {renderTxStatus()}

      {/* Conflict Warning */}
      {hasConflict && (
        <div className="flex items-center gap-2 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" />
          <span>{hasConflict}</span>
        </div>
      )}

      {/* Action Button */}
      <Button
        onClick={handleSubmit}
        className="w-full bg-yellow-500 text-white hover:bg-yellow-600 disabled:cursor-not-allowed disabled:bg-gray-500"
        disabled={!walletAddress || !amount || parseFloat(amount) <= 0 || isLoading || !reserve || !!hasConflict}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            {txStatus.status === "approving" ? "Approving..." : "Processing..."}
          </>
        ) : !walletAddress ? (
          "Connect Wallet"
        ) : !reserve ? (
          "Asset Not Supported"
        ) : (
          actionType.charAt(0).toUpperCase() + actionType.slice(1)
        )}
      </Button>

      {/* Info Section */}
      <div className="space-y-2 text-sm border-t border-border/30 pt-3">
        {/* Balances */}
        <div className="space-y-1 text-muted-foreground">
          <div className="flex justify-between">
            <span>Wallet Balance:</span>
            <span>
              {formatNumberWithCommas(parseFloat(walletBalance).toFixed(4))} {reserve?.symbol || selectedSymbol}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Supplied:</span>
            <span>
              {formatNumberWithCommas(parseFloat(suppliedBalance).toFixed(4))} {reserve?.symbol || selectedSymbol}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Borrowed:</span>
            <span>
              {formatNumberWithCommas(parseFloat(borrowedBalance).toFixed(4))} {reserve?.symbol || selectedSymbol}
            </span>
          </div>
        </div>

        {/* APY Info */}
        {marketData && (
          <div className="space-y-1 text-muted-foreground border-t border-border/30 pt-2 mt-2">
            <div className="flex justify-between">
              <span>Supply APY:</span>
              <span className="text-green-500">{marketData.supplyAPY}</span>
            </div>
            <div className="flex justify-between">
              <span>Borrow APY:</span>
              <span className="text-orange-500">{marketData.borrowAPY}</span>
            </div>
            <div className="flex justify-between">
              <span>Utilization:</span>
              <span>{marketData.utilization}</span>
            </div>
          </div>
        )}

        {/* Health Factor */}
        {userPosition && userPosition.totalDebtBase > 0n && (
          <div className="space-y-1 border-t border-border/30 pt-2 mt-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Health Factor:</span>
              <span className={getHealthFactorColor(userPosition.healthFactor)}>
                {formatHealthFactor(userPosition.healthFactor)}
              </span>
            </div>
            {/* Health Factor Progress Bar */}
            {(() => {
              const hfValue = userPosition.healthFactor ? Number(userPosition.healthFactor) / 1e18 : Infinity
              const percent = Math.min(100, Math.max(0, ((Math.min(hfValue, 3) - 1) / 2) * 100))
              const barColor = hfValue >= 2 ? '#22c55e' : hfValue >= 1.5 ? '#eab308' : hfValue >= 1 ? '#f97316' : '#ef4444'
              return (
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${percent}%`, backgroundColor: barColor }} />
                  </div>
                  {hfValue < 1.2 && (
                    <p className="text-xs text-red-400 flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" /> Liquidation risk
                    </p>
                  )}
                </div>
              )
            })()}
            <div className="flex justify-between text-muted-foreground">
              <span>Total Collateral:</span>
              <span>${(Number(userPosition.totalCollateralBase) / 1e8).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Total Debt:</span>
              <span>${(Number(userPosition.totalDebtBase) / 1e8).toFixed(2)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
})

export default LendingBorrowingComponent
