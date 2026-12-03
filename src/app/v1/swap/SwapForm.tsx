"use client"

import React, { useEffect, useMemo, useState, useCallback, useRef } from "react"
import { observer } from "mobx-react-lite"
import { Address } from "viem"
import { ArrowDownUp, AlertCircle, ChevronDown } from "lucide-react"

import { formatTokenAmount, TOKEN_LIST, TokenInfo, getTokenListForNetwork, getTokensForNetwork } from "@/config/tokens"
import networkStore from "@/stores/networkStore"
import { useAggregatorSwap } from "@/hooks/useAggregatorSwap"
import { useSwapQuote } from "@/hooks/useSwapQuote"
import { useWallets } from "@/providers/wallet-provider"
import { useTokenBalances } from "@/hooks/api/useTokenBalances"
import { useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SwapConfirmationModal } from "@/components/modals/SwapConfirmationModal"
import { notifyPromise } from "@/components/notification/notifications"
import { ErrorBoundary } from "@/components/security/ErrorBoundary"
import { SlippageSettings } from "@/components/swap/SlippageSettings"
import { TokenSelectorModal } from "@/components/swap/TokenSelectorModal"
import {
  formatInputValue,
  formatNumberWithCommas,
} from "@/utils/numberFormat"

interface SwapFormProps {
  initialFromToken?: string
  initialToToken?: string
}

const SwapForm: React.FC<SwapFormProps> = observer(({ initialFromToken, initialToToken }) => {
  // Use network-aware token list (reactive to network changes)
  const currentNetwork = networkStore.currentNetwork
  const currentTokenList = useMemo(() =>
    getTokenListForNetwork(currentNetwork),
    [currentNetwork]
  )
  const currentTokens = useMemo(() =>
    getTokensForNetwork(currentNetwork),
    [currentNetwork]
  )

  // Token selection state
  const [fromToken, setFromToken] = useState<TokenInfo>(() =>
    currentTokenList.find(t => t.symbol === (initialFromToken || "MON")) || currentTokens.MON || currentTokenList[0]
  )
  const [toToken, setToToken] = useState<TokenInfo>(() =>
    currentTokenList.find(t => t.symbol === (initialToToken || "USDC")) || currentTokens.USDC || currentTokenList[1]
  )

  // Track previous network to detect changes
  const prevNetworkRef = useRef(currentNetwork)

  // Reset tokens when network changes (CRITICAL for multi-chain support)
  // This ensures we use correct token addresses for each network
  useEffect(() => {
    // Only run when network actually changes (not on initial mount or token changes)
    if (prevNetworkRef.current === currentNetwork) {
      return
    }

    console.log(`[SwapForm] Network changed: ${prevNetworkRef.current} -> ${currentNetwork}, resetting tokens...`)
    prevNetworkRef.current = currentNetwork

    // Find the same token symbols in the new network's token list
    // Use functional updates to avoid stale closure issues
    setFromToken(prev => {
      const newToken = currentTokenList.find(t => t.symbol === prev.symbol)
        || currentTokens.MON
        || currentTokenList[0]
      if (newToken.address !== prev.address) {
        console.log(`[SwapForm] Updating fromToken: ${prev.address} -> ${newToken.address}`)
        return newToken
      }
      return prev
    })

    setToToken(prev => {
      const newToken = currentTokenList.find(t => t.symbol === prev.symbol)
        || currentTokens.USDC
        || currentTokenList[1]
      if (newToken.address !== prev.address) {
        console.log(`[SwapForm] Updating toToken: ${prev.address} -> ${newToken.address}`)
        return newToken
      }
      return prev
    })

    // Clear input when network changes (balances auto-refresh via React Query)
    setInputAmount("")
  }, [currentNetwork, currentTokenList, currentTokens])

  // Amount state
  const [inputAmount, setInputAmount] = useState<string>("")
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [isMounted, setIsMounted] = useState(false)

  // Mark as mounted after hydration
  useEffect(() => {
    setIsMounted(true)
  }, [])

  // Token selector modal state
  const [showTokenSelector, setShowTokenSelector] = useState<"from" | "to" | null>(null)

  // Slippage settings (in basis points: 50 = 0.5%)
  const [slippageBPS, setSlippageBPS] = useState(50)
  const [maxPriceImpactBPS, setMaxPriceImpactBPS] = useState(500)

  // Initialize Aggregator Swap hook
  const aggregatorSwap = useAggregatorSwap()
  const { state } = useWallets()
  const { selectedAccount } = state
  const walletAddress = selectedAccount?.address
  const queryClient = useQueryClient()

  // ✅ Use React Query for balance fetching (shared cache across components!)
  const { data: balanceData, isLoading: isLoadingBalances, refetch: refetchBalances } = useTokenBalances({
    address: walletAddress as Address,
    network: currentNetwork,
    enabled: !!walletAddress,
  })

  // Parse input amount to bigint
  const amountInBigInt = useMemo(() => {
    const parsed = parseFloat(inputAmount) || 0
    return BigInt(Math.floor(parsed * Math.pow(10, fromToken.decimals)))
  }, [inputAmount, fromToken.decimals])

  // Get swap quote from backend API
  // Only enable after mount to avoid SSR/hydration 404 errors
  const swapQuote = useSwapQuote({
    tokenIn: fromToken,
    tokenOut: toToken,
    amountIn: amountInBigInt,
    slippageBPS,
    maxPriceImpactBPS,
    enabled: isMounted && amountInBigInt > 0n && !!walletAddress,
    refetchInterval: 10000,
  })

  // Get balance for from token (from shared React Query cache)
  const fromTokenBalance = useMemo(() => {
    if (!balanceData?.balances) return 0
    const tokenBalance = balanceData.balances.find(
      b => b.tokenAddress.toLowerCase() === fromToken.address.toLowerCase()
    )
    return tokenBalance ? parseFloat(tokenBalance.formatted) : 0
  }, [balanceData, fromToken.address])

  const toTokenBalance = useMemo(() => {
    if (!balanceData?.balances) return 0
    const tokenBalance = balanceData.balances.find(
      b => b.tokenAddress.toLowerCase() === toToken.address.toLowerCase()
    )
    return tokenBalance ? parseFloat(tokenBalance.formatted) : 0
  }, [balanceData, toToken.address])

  const hasBalance = fromTokenBalance > 0
  const isLoggedIn = aggregatorSwap.isConnected && !!walletAddress

  // Quote data
  const expectedAmountOut = swapQuote.quote?.expectedAmountOut || 0n
  const minAmountOut = swapQuote.quote?.minAmountOut || 0n
  const priceImpact = swapQuote.quote?.priceImpactBPS || 0
  const estimatedGas = swapQuote.quote?.estimatedGas || 0n
  const routeInfo = swapQuote.quote?.route

  // Swap tokens position
  const handleSwapTokens = useCallback(() => {
    const tempFrom = fromToken
    setFromToken(toToken)
    setToToken(tempFrom)
    setInputAmount("")
  }, [fromToken, toToken])

  // Handle token selection
  const handleSelectToken = (token: TokenInfo) => {
    if (showTokenSelector === "from") {
      if (token.symbol === toToken.symbol) {
        // If selecting the same as toToken, swap them
        setToToken(fromToken)
      }
      setFromToken(token)
    } else if (showTokenSelector === "to") {
      if (token.symbol === fromToken.symbol) {
        // If selecting the same as fromToken, swap them
        setFromToken(toToken)
      }
      setToToken(token)
    }
    setShowTokenSelector(null)
    setInputAmount("")
  }

  // Handle max button
  const handleMaxClick = () => {
    setInputAmount(fromTokenBalance.toString())
  }

  // Handle percentage buttons
  const handlePercentageClick = (percentage: number) => {
    const amount = fromTokenBalance * percentage / 100
    setInputAmount(amount.toString())
  }

  const handleConfirmSwap = async () => {
    try {
      if (!swapQuote.quote) {
        throw new Error("No quote available. Please wait for quote to load.")
      }

      const loadingMessage = `Swapping ${fromToken.symbol} to ${toToken.symbol}...`

      const swapParams = {
        tokenIn: fromToken,
        tokenOut: toToken,
        amountIn: amountInBigInt,
        amountOutMin: swapQuote.quote.minAmountOut,
        maxPriceImpactBPS,
      }

      console.log('Executing swap with aggregator:', swapParams)

      const swapPromise = aggregatorSwap.executeSwap(swapParams)

      notifyPromise(
        swapPromise.then((result) => {
          if (!result.success) {
            throw new Error(result.error || "Swap execution failed")
          }
          // ✅ Invalidate balance cache to trigger refresh across all components
          queryClient.invalidateQueries({ queryKey: ['balances'] })
          return {
            title: "Swap successful",
            description: `Swapped via ${routeInfo?.dexName || 'DEX Aggregator'}`,
            txHash: result.txHash,
          }
        }),
        {
          loading: loadingMessage,
          success: (data) => data,
          error: (error: Error) => ({
            title: "Swap failed",
            description: error.message || "There was an error executing your swap.",
          }),
        }
      )

      await swapPromise
      setInputAmount("")
    } catch (error) {
      console.error("Error in handleConfirmSwap:", error)
    } finally {
      setShowConfirmation(false)
    }
  }

  return (
    <ErrorBoundary onError={(error, errorInfo) => console.error("SwapForm Error:", error, errorInfo)}>
      <div className="w-full max-w-md mx-auto">
        <div className="rounded-2xl bg-card2 p-4 shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Swap</h2>
            <SlippageSettings
              slippageBPS={slippageBPS}
              onSlippageChange={setSlippageBPS}
              maxPriceImpactBPS={maxPriceImpactBPS}
              onMaxPriceImpactChange={setMaxPriceImpactBPS}
            />
          </div>

          {/* From Token Input */}
          <div className="rounded-xl bg-card3 p-4 mb-2">
            <div className="flex justify-between text-xs text-muted-foreground mb-2">
              <span>You Pay</span>
              <span
                className="cursor-pointer hover:text-white"
                onClick={handleMaxClick}
              >
                Balance: {formatNumberWithCommas(fromTokenBalance)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                value={inputAmount}
                onChange={(e) => setInputAmount(e.target.value)}
                className="flex-1 border-none bg-transparent text-2xl font-semibold focus-visible:ring-0 p-0 h-auto"
                placeholder="0"
              />
              <button
                onClick={() => setShowTokenSelector("from")}
                className="flex items-center gap-2 rounded-full bg-card2 px-3 py-2 hover:bg-card2/80 transition-colors"
              >
                {fromToken.logoUrl && (
                  <img src={fromToken.logoUrl} alt={fromToken.symbol} className="w-6 h-6 rounded-full" />
                )}
                <span className="font-medium">{fromToken.symbol}</span>
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            {/* Quick percentage buttons */}
            <div className="flex gap-2 mt-3">
              {[25, 50, 75, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => handlePercentageClick(pct)}
                  disabled={!hasBalance}
                  className="flex-1 py-1.5 text-xs rounded-lg bg-card2 text-muted-foreground hover:bg-card2/80 hover:text-white disabled:opacity-50 transition-colors"
                >
                  {pct === 100 ? "MAX" : `${pct}%`}
                </button>
              ))}
            </div>
          </div>

          {/* Swap Button */}
          <div className="flex justify-center -my-3 relative z-10">
            <button
              onClick={handleSwapTokens}
              className="rounded-xl bg-card3 p-2 border-4 border-card2 hover:bg-card3/80 transition-colors"
            >
              <ArrowDownUp className="w-5 h-5" />
            </button>
          </div>

          {/* To Token Input */}
          <div className="rounded-xl bg-card3 p-4 mt-2">
            <div className="flex justify-between text-xs text-muted-foreground mb-2">
              <span>You Receive</span>
              <span>Balance: {formatNumberWithCommas(toTokenBalance)}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 text-2xl font-semibold text-muted-foreground">
                {swapQuote.isLoading && amountInBigInt > 0n ? (
                  <span className="animate-pulse">...</span>
                ) : expectedAmountOut > 0n ? (
                  <span className="text-white">
                    {formatTokenAmount(expectedAmountOut, toToken.decimals, 6)}
                  </span>
                ) : (
                  "0"
                )}
              </div>
              <button
                onClick={() => setShowTokenSelector("to")}
                className="flex items-center gap-2 rounded-full bg-card2 px-3 py-2 hover:bg-card2/80 transition-colors"
              >
                {toToken.logoUrl && (
                  <img src={toToken.logoUrl} alt={toToken.symbol} className="w-6 h-6 rounded-full" />
                )}
                <span className="font-medium">{toToken.symbol}</span>
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
          </div>

          {/* Quote Details */}
          {swapQuote.quote && amountInBigInt > 0n && (
            <div className="mt-3 rounded-xl bg-card3/50 p-3 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Rate</span>
                <span>
                  1 {fromToken.symbol} = {(parseFloat(formatTokenAmount(expectedAmountOut, toToken.decimals, 8)) / (parseFloat(inputAmount) || 1)).toFixed(6)} {toToken.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Price Impact</span>
                <span className={`font-medium ${
                  priceImpact > 100 ? 'text-red-500' :
                  priceImpact > 50 ? 'text-yellow-500' : 'text-green-500'
                }`}>
                  {(priceImpact / 100).toFixed(2)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Min. Received</span>
                <span>{formatTokenAmount(minAmountOut, toToken.decimals, 6)} {toToken.symbol}</span>
              </div>
              {routeInfo && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Route</span>
                  <span className="text-blue-400">{routeInfo.path.join(' → ')}</span>
                </div>
              )}
            </div>
          )}

          {/* Swap Button */}
          <Button
            className="w-full mt-4 h-12 text-base font-semibold bg-primary hover:bg-primary/90"
            onClick={() => setShowConfirmation(true)}
            disabled={
              aggregatorSwap.isLoading ||
              !hasBalance ||
              !isLoggedIn ||
              isLoadingBalances ||
              swapQuote.isLoading ||
              !swapQuote.quote ||
              amountInBigInt === 0n
            }
          >
            {aggregatorSwap.isLoading
              ? "Processing..."
              : swapQuote.isLoading && amountInBigInt > 0n
                ? "Getting Quote..."
                : isLoadingBalances
                  ? "Loading..."
                  : !isLoggedIn
                    ? "Connect Wallet"
                    : !hasBalance
                      ? `Insufficient ${fromToken.symbol}`
                      : amountInBigInt === 0n
                        ? "Enter Amount"
                        : !swapQuote.quote
                          ? "No Route Found"
                          : "Swap"}
          </Button>

          {/* Warnings */}
          {priceImpact > 100 && (
            <div className="flex items-center gap-2 rounded-xl bg-red-500/10 p-3 text-xs mt-3">
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
              <span className="text-red-400">High price impact: {(priceImpact / 100).toFixed(2)}%</span>
            </div>
          )}

          {swapQuote.error && (
            <div className="flex items-center gap-2 rounded-xl bg-yellow-500/10 p-3 text-xs mt-3">
              <AlertCircle className="w-4 h-4 text-yellow-500 flex-shrink-0" />
              <span className="text-yellow-400 truncate">{swapQuote.error.message || 'Quote error'}</span>
            </div>
          )}
        </div>

        {/* Token Selector Modal */}
        <TokenSelectorModal
          isOpen={showTokenSelector !== null}
          onClose={() => setShowTokenSelector(null)}
          onSelect={handleSelectToken}
          excludeToken={showTokenSelector === "from" ? toToken.symbol : fromToken.symbol}
        />

        {/* Swap Confirmation Modal */}
        <SwapConfirmationModal
          isOpen={showConfirmation}
          onClose={() => setShowConfirmation(false)}
          onConfirm={handleConfirmSwap}
          isLoading={aggregatorSwap.isLoading}
          orderDetails={{
            side: "buy",
            fromToken: {
              symbol: fromToken.symbol,
              amount: parseFloat(inputAmount) || 0,
            },
            toToken: {
              symbol: toToken.symbol,
              expectedAmount: expectedAmountOut,
              minAmount: minAmountOut,
              decimals: toToken.decimals,
            },
            orderType: "market",
            priceImpactBPS: priceImpact,
            slippageBPS: slippageBPS,
            estimatedGas: estimatedGas,
            route: routeInfo?.path,
          }}
        />
      </div>
    </ErrorBoundary>
  )
})

export default SwapForm
