"use client"

import React, { useEffect, useMemo, useState, useCallback, useRef } from "react"
import { selectedCoinStore } from "@/stores/selectedCoinStore"
import { tradeFormStore } from "@/stores/tradeFormStore"
import tradingModeStore from "@/stores/tradingModeStore"
import orderTypeStore from "@/stores/orderTypeStore"
import {
  formatInputValue,
  formatNumberWithCommas,
} from "@/utils/numberFormat"
import { observer } from "mobx-react-lite"
import { Address } from "viem"

import { formatTokenAmount, getTokenBySymbol, TokenInfo, detectWrapUnwrap, isNativeMON, getTokenListForNetwork, getTokensForNetwork } from "@/config/tokens"
import networkStore from "@/stores/networkStore"
import { useAggregatorSwap } from "@/hooks/useAggregatorSwap"
import { useSwapQuote } from "@/hooks/useSwapQuote"
import { useWallets } from "@/providers/wallet-provider"
import { useTokenBalances } from "@/hooks/api/useTokenBalances"
import { useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SwapConfirmationModal } from "@/components/modals/SwapConfirmationModal"
import { KuruMarginModal } from "@/components/modals/KuruMarginModal"
import { notifyPromise } from "@/components/notification/notifications"
import { ErrorBoundary } from "@/components/security/ErrorBoundary"
import { SlippageSettings } from "@/components/swap/SlippageSettings"
import { TokenSelectorModal } from "@/components/swap/TokenSelectorModal"
import { useKuruMargin } from "@/hooks/useKuruMargin"
import { useKuruLimitOrder } from "@/hooks/useKuruLimitOrder"
import { useKuruMarket } from "@/hooks/useKuruMarket"
import { AlertCircle, ChevronDown, ArrowDownUp, Wallet, Zap, BarChart3, TrendingUp, Target, Banknote } from "lucide-react"

// Quote token priority for Kuru market lookup (outside component to avoid recreation)
const getQuotePriority = (symbol: string): number => {
  const upper = symbol.toUpperCase()
  if (upper === 'MON' || upper === 'WMON') return 4
  if (upper === 'USDC') return 3
  if (upper === 'USDT') return 2
  if (upper === 'AUSD') return 1
  return 0 // Not a quote token
}

// Smart number formatter - removes trailing zeros but keeps meaningful decimals
const formatSmartNumber = (value: number, maxDecimals: number = 6): string => {
  if (value === 0) return '0'
  // Format with max decimals, then remove trailing zeros
  const formatted = value.toFixed(maxDecimals)
  // Remove trailing zeros and unnecessary decimal point
  return formatted.replace(/\.?0+$/, '') || '0'
}

const BuySellForm: React.FC = observer(() => {
  const form = tradeFormStore
  const coin = selectedCoinStore.selectedCoin
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [isMounted, setIsMounted] = useState(false) // For hydration safety
  const queryClient = useQueryClient()

  // Read isLiteMode only after mount to avoid hydration mismatch
  const isLiteMode = isMounted ? tradingModeStore.isLiteMode : false
  const isLimitOrder = isMounted ? orderTypeStore.isLimitOrder : false

  // Initialize stores and mark as mounted
  useEffect(() => {
    setIsMounted(true)
    tradingModeStore.init()
    orderTypeStore.init()
  }, [])

  // Token selector modal state - "to" allowed in lite mode
  const [showTokenSelector, setShowTokenSelector] = useState<"from" | "to" | null>(null)

  // Slippage settings (in basis points: 50 = 0.5%)
  const [slippageBPS, setSlippageBPS] = useState(50) // 0.5% default
  const [maxPriceImpactBPS, setMaxPriceImpactBPS] = useState(500) // 5% default

  // Kuru margin modal state for limit orders
  const [showMarginModal, setShowMarginModal] = useState(false)
  const [marginModalMode, setMarginModalMode] = useState<'deposit' | 'withdraw'>('deposit')
  const [marginToken, setMarginToken] = useState<TokenInfo | null>(null)

  // Get current network from store
  const currentNetwork = networkStore.currentNetwork
  const currentTokenList = useMemo(() => getTokenListForNetwork(currentNetwork), [currentNetwork])
  const currentTokens = useMemo(() => getTokensForNetwork(currentNetwork), [currentNetwork])

  // Get current trading pair from the selected coin (base token from URL)
  const baseToken = useMemo(() => {
    if (coin?.symbol) {
      // First try static token list
      const staticToken = getTokenBySymbol(coin.symbol, currentNetwork)
      if (staticToken) {
        return staticToken
      }

      // For discovered tokens (not in static list), create TokenInfo from coin data
      if (coin.address && coin.address !== '0x0000000000000000000000000000000000000000') {
        const discoveredToken: TokenInfo = {
          symbol: coin.symbol,
          name: coin.name || coin.symbol,
          address: coin.address as `0x${string}`,
          decimals: coin.decimals || 18,
          logoUrl: coin.logo || undefined,
        }
        return discoveredToken
      }
    }
    return currentTokens.WMON
  }, [coin?.symbol, coin?.address, coin?.name, coin?.decimals, coin?.logo, currentNetwork, currentTokens])

  // Flexible token selection - user can choose any token pair
  // Default to MON (native token) as the "from" token - industry standard
  const [fromToken, setFromToken] = useState<TokenInfo>(() =>
    getTokenBySymbol("MON", currentNetwork) || currentTokens.MON || currentTokenList[0]
  )
  const [toToken, setToToken] = useState<TokenInfo>(() =>
    baseToken || currentTokens.WMON || currentTokenList[1]
  )

  // Track previous network to detect changes
  const prevNetworkRef = useRef(currentNetwork)

  // Reset tokens when network changes
  useEffect(() => {
    if (prevNetworkRef.current === currentNetwork) return

    console.log(`[BuySellForm] Network changed: ${prevNetworkRef.current} -> ${currentNetwork}`)
    prevNetworkRef.current = currentNetwork

    // Update tokens for new network
    setFromToken(prev => {
      const newToken = getTokenBySymbol(prev.symbol, currentNetwork) || currentTokens.MON || currentTokenList[0]
      return newToken
    })
    setToToken(prev => {
      const newToken = getTokenBySymbol(prev.symbol, currentNetwork) || currentTokens.WMON || currentTokenList[1]
      return newToken
    })
    form.setOrderValue(0)
  }, [currentNetwork, currentTokenList, currentTokens, form])

  // Sync toToken with baseToken from URL when baseToken changes (URL navigation)
  // NOTE: Only depends on baseToken, NOT toToken - otherwise it overrides user swaps
  const prevBaseTokenRef = useRef(baseToken?.symbol)
  useEffect(() => {
    // Only sync if baseToken actually changed (URL navigation), not on every render
    if (baseToken && prevBaseTokenRef.current !== baseToken.symbol) {
      prevBaseTokenRef.current = baseToken.symbol
      setToToken(baseToken)
      // Reset form when token changes via URL navigation
      form.setOrderValue(0)
    }
  }, [baseToken, form])

  // Initialize Aggregator Swap hook
  const aggregatorSwap = useAggregatorSwap()
  const { state } = useWallets()
  const { selectedAccount } = state

  // Get the Turnkey wallet address
  const walletAddress = selectedAccount?.address

  // Kuru hooks for limit orders
  const kuruMargin = useKuruMargin()
  const kuruLimitOrder = useKuruLimitOrder()

  // Determine base/quote for Kuru market lookup (memoized)
  // Kuru markets are structured as BASE/QUOTE (e.g., CHOG/MON, CHOG/USDC)
  const { kuruBaseSymbol, kuruQuoteSymbol, isSellingBase } = useMemo(() => {
    const fromPriority = getQuotePriority(fromToken.symbol)
    const toPriority = getQuotePriority(toToken.symbol)

    // The token with higher quote priority becomes the quote token
    const baseSymbol = fromPriority > toPriority ? toToken.symbol : fromToken.symbol
    const quoteSymbol = fromPriority > toPriority ? fromToken.symbol : toToken.symbol
    const sellingBase = baseSymbol === fromToken.symbol

    return {
      kuruBaseSymbol: baseSymbol,
      kuruQuoteSymbol: quoteSymbol === 'WMON' ? 'MON' : quoteSymbol,
      isSellingBase: sellingBase,
    }
  }, [fromToken.symbol, toToken.symbol])

  // Get Kuru market address for the current token pair (only when limit order mode)
  const kuruMarket = useKuruMarket({
    baseSymbol: kuruBaseSymbol,
    quoteSymbol: kuruQuoteSymbol,
    enabled: isLimitOrder && !!kuruBaseSymbol,
  })

  // ✅ Use React Query for balance fetching (shared cache across components!)
  const { data: balanceData, isLoading: isLoadingBalances } = useTokenBalances({
    address: walletAddress as Address,
    network: currentNetwork,
    enabled: !!walletAddress,
  })

  // Detect wrap/unwrap operation (MON ↔ WMON)
  // Wrap: MON → WMON, Unwrap: WMON → MON (1:1 ratio, no DEX needed)
  const wrapUnwrapOperation = useMemo(() => {
    return detectWrapUnwrap(fromToken, toToken)
  }, [fromToken, toToken])

  // Get swap quote from backend API
  // SKIP quote for wrap/unwrap - they're always 1:1 ratio
  // Only enable after mount to avoid SSR/hydration 404 errors
  const swapQuote = useSwapQuote({
    tokenIn: fromToken,
    tokenOut: toToken,
    amountIn: BigInt(Math.floor(form.orderValue * Math.pow(10, fromToken.decimals))),
    slippageBPS,
    maxPriceImpactBPS,
    enabled: isMounted && form.orderValue > 0 && !!walletAddress && !wrapUnwrapOperation,
    refetchInterval: 10000, // Refetch every 10 seconds
  })

  useEffect(() => {
    if (coin) {
      form.setPrice(coin.price)
    }
  }, [coin, form])

  // Swap tokens position - swaps from/to but toToken stays as base token from URL
  const handleSwapTokens = useCallback(() => {
    const tempFrom = fromToken
    setFromToken(toToken)
    setToToken(tempFrom)
    form.setOrderValue(0)
  }, [fromToken, toToken, form])

  // Handle token selection from modal - "from" always, "to" in lite mode
  const handleSelectToken = (token: TokenInfo) => {
    if (showTokenSelector === "from") {
      // If selecting the same as toToken, swap them
      if (token.symbol === toToken.symbol) {
        setToToken(fromToken)
      }
      setFromToken(token)
    } else if (showTokenSelector === "to" && isLiteMode) {
      // If selecting the same as fromToken, swap them
      if (token.symbol === fromToken.symbol) {
        setFromToken(toToken)
      }
      setToToken(token)
    }
    setShowTokenSelector(null)
    form.setOrderValue(0)
  }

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

  const formattedFromTokenBalance = useMemo(() => {
    return formatNumberWithCommas(fromTokenBalance)
  }, [fromTokenBalance])

  // Fetch margin balance for limit orders (only when limit order mode is active)
  // Need margin balance for the token user is selling (fromToken)
  const [marginBalance, setMarginBalance] = useState<bigint>(0n)
  const [isLoadingMarginBalance, setIsLoadingMarginBalance] = useState(false)
  const marginBalanceFetchedRef = useRef<string | null>(null)

  // Stable references for margin balance fetching
  const getMarginBalanceFn = kuruMargin.getMarginBalance
  const isMarginConnected = kuruMargin.isConnected
  const fromTokenAddress = fromToken.address
  const fromTokenSymbol = fromToken.symbol
  const fromTokenDecimals = fromToken.decimals

  // Fetch margin balance when limit order mode is enabled
  // Only fetch once when token changes
  useEffect(() => {
    if (!isLimitOrder || !isMarginConnected) {
      setMarginBalance(0n)
      marginBalanceFetchedRef.current = null
      return
    }

    // Skip if already fetched for this token
    const tokenKey = `${fromTokenAddress}-${fromTokenSymbol}`
    if (marginBalanceFetchedRef.current === tokenKey) {
      return
    }

    let cancelled = false

    const fetchMarginBalance = async () => {
      setIsLoadingMarginBalance(true)
      try {
        const tokenInfo: TokenInfo = {
          address: fromTokenAddress as `0x${string}`,
          symbol: fromTokenSymbol,
          decimals: fromTokenDecimals,
          name: fromTokenSymbol,
        }
        const balance = await getMarginBalanceFn(tokenInfo)
        if (!cancelled) {
          setMarginBalance(balance)
          marginBalanceFetchedRef.current = tokenKey
          console.log(`[BuySellForm] Margin balance for ${fromTokenSymbol}:`, balance.toString())
        }
      } catch (error) {
        if (!cancelled) {
          console.error('[BuySellForm] Failed to fetch margin balance:', error)
          setMarginBalance(0n)
        }
      } finally {
        if (!cancelled) {
          setIsLoadingMarginBalance(false)
        }
      }
    }

    fetchMarginBalance()

    return () => {
      cancelled = true
    }
  }, [isLimitOrder, isMarginConnected, fromTokenAddress, fromTokenSymbol, fromTokenDecimals, getMarginBalanceFn])

  const hasBalance = fromTokenBalance > 0
  const isLoggedIn = aggregatorSwap.isConnected && !!walletAddress

  // Get quote data for display
  // For wrap/unwrap, use 1:1 ratio (same amount in = amount out)
  const wrapUnwrapAmountOut = useMemo(() => {
    if (!wrapUnwrapOperation) return 0n
    return BigInt(Math.floor(form.orderValue * Math.pow(10, toToken.decimals)))
  }, [wrapUnwrapOperation, form.orderValue, toToken.decimals])

  // Calculate expected output for limit orders based on limit price
  const limitExpectedAmountOut = useMemo(() => {
    if (!isLimitOrder || !orderTypeStore.limitPrice || form.orderValue === 0) return 0n
    const limitPrice = parseFloat(orderTypeStore.limitPrice)
    if (isNaN(limitPrice) || limitPrice <= 0) return 0n
    // Limit price is "how much toToken per 1 fromToken"
    const expectedAmount = form.orderValue * limitPrice
    return BigInt(Math.floor(expectedAmount * Math.pow(10, toToken.decimals)))
  }, [isLimitOrder, form.orderValue, toToken.decimals])

  const expectedAmountOut = isLimitOrder && limitExpectedAmountOut > 0n
    ? limitExpectedAmountOut
    : wrapUnwrapOperation
      ? wrapUnwrapAmountOut
      : (swapQuote.quote?.expectedAmountOut || 0n)
  const minAmountOut = wrapUnwrapOperation ? wrapUnwrapAmountOut : (swapQuote.quote?.minAmountOut || 0n)
  const priceImpact = wrapUnwrapOperation ? 0 : (swapQuote.quote?.priceImpactBPS || 0)
  const estimatedGas = swapQuote.quote?.estimatedGas || 0n
  const routeInfo = wrapUnwrapOperation ? null : swapQuote.quote?.route

  // Calculate required margin amount for limit order (in wei)
  const requiredMarginAmount = useMemo(() => {
    if (!isLimitOrder || form.orderValue === 0) return 0n
    return BigInt(Math.floor(form.orderValue * Math.pow(10, fromToken.decimals)))
  }, [isLimitOrder, form.orderValue, fromToken.decimals])

  // Check if margin balance is sufficient
  const hasEnoughMargin = marginBalance >= requiredMarginAmount

  // Calculate how much more deposit is needed
  const marginDeficit = requiredMarginAmount > marginBalance
    ? requiredMarginAmount - marginBalance
    : 0n

  // Calculate order size in base token terms for limit orders
  const limitOrderSize = useMemo(() => {
    if (!isLimitOrder || form.orderValue === 0 || !orderTypeStore.limitPrice) return 0
    const limitPrice = parseFloat(orderTypeStore.limitPrice)
    if (isNaN(limitPrice) || limitPrice <= 0) return 0

    // If buying base (selling quote), size = quote amount * price
    // If selling base, size = form.orderValue
    return isSellingBase ? form.orderValue : form.orderValue * limitPrice
  }, [isLimitOrder, form.orderValue, isSellingBase])

  // Check minimum size requirement
  const minOrderSize = useMemo(() => {
    if (!kuruMarket.data?.marketParams) return 0
    const { minSize, sizePrecision } = kuruMarket.data.marketParams
    return minSize / sizePrecision
  }, [kuruMarket.data?.marketParams])

  const isBelowMinSize = limitOrderSize > 0 && minOrderSize > 0 && limitOrderSize < minOrderSize

  // Handler for placing limit order on Kuru CLOB
  const handlePlaceLimitOrder = async () => {
    if (!kuruMarket.data?.marketAddress || !kuruMarket.data?.marketParams) {
      notifyPromise(Promise.reject(new Error('No Kuru market found for this pair')), {
        loading: '',
        success: () => ({ title: 'Success', description: '' }),
        error: (error: Error) => ({
          title: 'Limit Order Failed',
          description: error.message || 'No market found',
        }),
      })
      return
    }

    const limitPrice = parseFloat(orderTypeStore.limitPrice)
    if (isNaN(limitPrice) || limitPrice <= 0) {
      notifyPromise(Promise.reject(new Error('Invalid limit price')), {
        loading: '',
        success: () => ({ title: 'Success', description: '' }),
        error: (error: Error) => ({
          title: 'Limit Order Failed',
          description: error.message,
        }),
      })
      return
    }

    // Check margin balance
    if (!hasEnoughMargin) {
      // Open deposit modal to let user deposit more
      setMarginToken(fromToken)
      setMarginModalMode('deposit')
      setShowMarginModal(true)
      return
    }

    // Determine order direction based on which token is base
    // If selling base token -> sell order (isBuy = false)
    // If buying base token (selling quote) -> buy order (isBuy = true)
    const isBuyOrder = !isSellingBase

    // Kuru orderbook expects:
    // - Size always in BASE token terms
    // - Price in QUOTE per BASE (e.g., MON per CHOG for CHOG/MON market)
    //
    // User enters limit price as "how much toToken per fromToken"
    // If user is BUYING base (selling quote):
    //   - User enters: "1 MON = 16.21 CHOG" (fromToken=MON, toToken=CHOG)
    //   - orderSize = quoteAmount * userPrice = 1 * 16.21 = 16.21 CHOG
    //   - orderPrice = 1 / userPrice = 1/16.21 = 0.0617 MON per CHOG
    // If user is SELLING base (buying quote):
    //   - User enters: "1 CHOG = 0.0617 MON" (fromToken=CHOG, toToken=MON)
    //   - orderSize = form.orderValue (already in base terms)
    //   - orderPrice = limitPrice (already in quote per base)

    let orderSize: number
    let orderPrice: number

    if (isBuyOrder) {
      // Buying base token with quote token
      // Size = quote amount * user's price (converts to base amount)
      // Price = 1 / user's price (inverts to quote per base)
      orderSize = form.orderValue * limitPrice
      orderPrice = 1 / limitPrice
    } else {
      // Selling base token for quote token
      // Size = form.orderValue (already in base)
      // Price = limitPrice (already in quote per base)
      orderSize = form.orderValue
      orderPrice = limitPrice
    }

    // Place the limit order
    console.log('[BuySellForm] Placing limit order on Kuru:', {
      market: kuruMarket.data.marketAddress,
      marketParams: kuruMarket.data.marketParams,
      baseToken: kuruBaseSymbol,
      quoteToken: kuruQuoteSymbol,
      userPrice: limitPrice,
      orderPrice,
      userSize: form.orderValue,
      orderSize,
      isBuy: isBuyOrder,
      isSellingBase,
    })

    const orderPromise = kuruLimitOrder.placeLimitOrder({
      orderbookAddress: kuruMarket.data.marketAddress as `0x${string}`,
      marketParams: kuruMarket.data.marketParams,
      price: orderPrice,
      size: orderSize,
      isBuy: isBuyOrder,
      postOnly: false,
    })

    notifyPromise(
      orderPromise.then((result) => {
        if (!result.success) {
          throw new Error(result.error || 'Limit order failed')
        }
        // Refresh balances
        queryClient.invalidateQueries({ queryKey: ['balances'] })
        // Refresh margin balance
        kuruMargin.getMarginBalance(fromToken).then(setMarginBalance)
        form.setOrderValue(0)
        orderTypeStore.setLimitPrice('')
        return {
          title: 'Limit Order Placed',
          description: `Sell ${form.orderValue} ${fromToken.symbol} at ${limitPrice} ${toToken.symbol}`,
          txHash: result.txHash,
        }
      }),
      {
        loading: `Placing limit order: Sell ${form.orderValue} ${fromToken.symbol}...`,
        success: (data) => data,
        error: (error: Error) => ({
          title: 'Limit Order Failed',
          description: error.message || 'Failed to place limit order',
        }),
      }
    )

    setShowConfirmation(false)
  }

  // Handler for opening margin deposit modal
  const handleOpenMarginDeposit = () => {
    setMarginToken(fromToken)
    setMarginModalMode('deposit')
    setShowMarginModal(true)
  }

  // Callback when margin deposit/withdraw succeeds
  const handleMarginSuccess = async () => {
    // Refresh margin balance
    if (fromToken) {
      const newBalance = await kuruMargin.getMarginBalance(fromToken)
      setMarginBalance(newBalance)
    }
    // Refresh wallet balance
    queryClient.invalidateQueries({ queryKey: ['balances'] })
  }

  const handleConfirmOrder = async () => {
    try {
      // Validate quote exists (skip for wrap/unwrap which doesn't need DEX quote)
      if (!wrapUnwrapOperation && !swapQuote.quote) {
        throw new Error("No quote available. Please wait for quote to load.")
      }

      // Show loading notification
      const loadingMessage = wrapUnwrapOperation === 'wrap'
        ? `Wrapping ${fromToken.symbol} to ${toToken.symbol}...`
        : wrapUnwrapOperation === 'unwrap'
          ? `Unwrapping ${fromToken.symbol} to ${toToken.symbol}...`
          : `Swapping ${fromToken.symbol} to ${toToken.symbol}...`

      // Validate input amount
      const amountIn = BigInt(Math.floor(form.orderValue * Math.pow(10, fromToken.decimals)))
      if (amountIn === 0n) {
        throw new Error("Please enter a valid amount")
      }

      // Use quote data from backend API (or 1:1 for wrap/unwrap)
      const swapParams = {
        tokenIn: fromToken,
        tokenOut: toToken,
        amountIn,
        amountOutMin: wrapUnwrapOperation ? amountIn : swapQuote.quote!.minAmountOut,
        maxPriceImpactBPS,
      }

      console.log('Executing swap with aggregator:', swapParams, 'Operation:', wrapUnwrapOperation || 'swap')

      // Create a promise that resolves when the swap is complete
      const swapPromise = aggregatorSwap.executeSwap(swapParams)

      // Show the loading notification and handle the result
      notifyPromise(
        swapPromise.then((result) => {
          if (!result.success) {
            throw new Error(result.error || "Aggregator swap execution failed")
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

      // Wait for the swap to complete before closing the modal
      await swapPromise
      form.setOrderValue(0)
    } catch (error) {
      console.error("Error in handleConfirmOrder:", error)
      // Show error notification if not already handled
      if (
        !(
          error instanceof Error &&
          error.message.includes("swap execution failed")
        )
      ) {
        notifyPromise(Promise.reject(error), {
          loading: "",
          success: () => ({ title: "Success", description: "" }),
          error: (error: Error) => ({
            title: "Swap failed",
            description: error.message || "There was an error executing your swap.",
          }),
        })
      }
    } finally {
      setShowConfirmation(false)
    }
  }

  return (
    <ErrorBoundary
      onError={(error, errorInfo) => {
        console.error("BuySellForm Error:", error, errorInfo)
      }}
    >
      <div className="w-full rounded-lg bg-card2 text-sm">
        {/* Header with Mode Toggle, Order Type Toggle, and Slippage Settings */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            {/* Lite/Pro Mode Toggle */}
            <div className="flex items-center gap-1 bg-card3 rounded-lg p-0.5">
              <button
                onClick={() => tradingModeStore.setMode("lite")}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors ${
                  isLiteMode
                    ? "bg-primary text-black font-medium"
                    : "text-muted-foreground hover:text-white"
                }`}
              >
                <Zap className="w-3 h-3" />
                Lite
              </button>
              <button
                onClick={() => tradingModeStore.setMode("pro")}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors ${
                  !isLiteMode
                    ? "bg-primary text-black font-medium"
                    : "text-muted-foreground hover:text-white"
                }`}
              >
                <BarChart3 className="w-3 h-3" />
                Pro
              </button>
            </div>

            {/* Trade/Limit Order Type Toggle */}
            <div className="flex items-center gap-1 bg-card3 rounded-lg p-0.5">
              <button
                onClick={() => orderTypeStore.setOrderType("market")}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors ${
                  !isLimitOrder
                    ? "bg-green-500 text-black font-medium"
                    : "text-muted-foreground hover:text-white"
                }`}
                title="Market Order - Execute at current market price"
              >
                <TrendingUp className="w-3 h-3" />
                Trade
              </button>
              <button
                onClick={() => orderTypeStore.setOrderType("limit")}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors ${
                  isLimitOrder
                    ? "bg-blue-500 text-black font-medium"
                    : "text-muted-foreground hover:text-white"
                }`}
                title="Limit Order - Set your price (click orderbook to set)"
              >
                <Target className="w-3 h-3" />
                Limit
              </button>
            </div>
          </div>
          <SlippageSettings
            slippageBPS={slippageBPS}
            onSlippageChange={setSlippageBPS}
            maxPriceImpactBPS={maxPriceImpactBPS}
            onMaxPriceImpactChange={setMaxPriceImpactBPS}
          />
        </div>

        {/* From Token Input */}
        <div className="rounded-xl bg-card3 p-3 mb-1">
          <div className="flex justify-between items-center text-[10px] text-muted-foreground mb-1.5">
            <span>{isLimitOrder ? "Selling" : "You Pay"}</span>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                <Wallet className="w-3 h-3" />
                <span
                  className="cursor-pointer hover:text-white"
                  onClick={() => form.setOrderValue(fromTokenBalance)}
                >
                  {formattedFromTokenBalance}
                </span>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => form.setOrderValue(fromTokenBalance * 0.5)}
                  disabled={!hasBalance}
                  className="px-1.5 py-0.5 rounded bg-card2 text-muted-foreground hover:bg-card2/80 hover:text-white disabled:opacity-50 transition-colors"
                >
                  HALF
                </button>
                <button
                  type="button"
                  onClick={() => form.setOrderValue(fromTokenBalance)}
                  disabled={!hasBalance}
                  className="px-1.5 py-0.5 rounded bg-card2 text-muted-foreground hover:bg-card2/80 hover:text-white disabled:opacity-50 transition-colors"
                >
                  MAX
                </button>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              value={formatInputValue(form.orderValue)}
              onChange={(e) => {
                const value = e.target.value.replace(/[^0-9.]/g, "")
                form.setOrderValue(parseFloat(value) || 0)
              }}
              className="flex-1 border-none bg-transparent text-lg font-semibold focus-visible:ring-0 p-0 h-auto"
              placeholder="0"
            />
            <button
              onClick={() => setShowTokenSelector("from")}
              className="flex items-center gap-1.5 rounded-full bg-card2 px-2.5 py-1.5 hover:bg-card2/80 transition-colors text-xs"
            >
              {fromToken.logoUrl && (
                <img src={fromToken.logoUrl} alt={fromToken.symbol} className="w-5 h-5 rounded-full" />
              )}
              <span className="font-medium">{fromToken.symbol}</span>
              <ChevronDown className="w-3 h-3 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Swap Button */}
        <div className="flex justify-center -my-2 relative z-10">
          <button
            onClick={handleSwapTokens}
            className="rounded-lg bg-card3 p-1.5 border-2 border-card2 hover:bg-card3/80 transition-colors"
          >
            <ArrowDownUp className="w-4 h-4" />
          </button>
        </div>

        {/* Limit Price Input - Jupiter-style with clear rate info */}
        {isLimitOrder && (
          <div className="rounded-xl bg-card3 p-3 mt-1 border border-blue-500/30">
            {/* Rate input header */}
            <div className="flex justify-between items-center text-[10px] text-muted-foreground mb-1.5">
              <span className="flex items-center gap-1">
                <Target className="w-3 h-3 text-blue-400" />
                <span className="text-blue-400 font-medium">Sell 1 {fromToken.symbol} at</span>
              </span>
              <span className="text-muted-foreground hover:text-blue-400 cursor-pointer" onClick={() => {
                // Set market rate as limit price (calculate from actual quote amounts with correct decimals)
                if (swapQuote.quote && form.orderValue > 0) {
                  const amountOutFormatted = parseFloat(formatTokenAmount(swapQuote.quote.expectedAmountOut, toToken.decimals, 8))
                  const marketRate = amountOutFormatted / form.orderValue
                  if (marketRate > 0 && isFinite(marketRate)) {
                    orderTypeStore.setLimitPrice(marketRate.toFixed(6))
                  }
                }
              }}>
                Use Market Rate
              </span>
            </div>

            {/* Rate input */}
            <div className="flex items-center gap-2">
              <Input
                type="text"
                value={orderTypeStore.limitPrice}
                onChange={(e) => orderTypeStore.setLimitPrice(e.target.value)}
                placeholder="0.00"
                className="flex-1 bg-transparent border-none text-lg font-semibold focus:ring-0 focus:outline-none p-0 h-auto"
              />
              <div className="flex items-center gap-1.5 rounded-full bg-card2 px-2.5 py-1.5 text-xs">
                {toToken.logoUrl && (
                  <img src={toToken.logoUrl} alt={toToken.symbol} className="w-4 h-4 rounded-full" />
                )}
                <span className="font-medium text-blue-400">{toToken.symbol}</span>
              </div>
            </div>

            {/* Order summary - shows what you'll get */}
            {orderTypeStore.limitPrice && parseFloat(orderTypeStore.limitPrice) > 0 && form.orderValue > 0 && (
              <div className="mt-2 pt-2 border-t border-border/30 text-[10px]">
                <div className="flex justify-between text-muted-foreground">
                  <span>You receive</span>
                  <span className="text-white font-medium">
                    {(form.orderValue * parseFloat(orderTypeStore.limitPrice)).toFixed(6)} {toToken.symbol}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground mt-1">
                  <span>When rate reaches</span>
                  <span className="text-blue-400">
                    1 {fromToken.symbol} = {orderTypeStore.limitPrice} {toToken.symbol}
                  </span>
                </div>
              </div>
            )}

            {/* Hint to click orderbook */}
            {!orderTypeStore.limitPrice && (
              <div className="mt-2 text-[10px] text-muted-foreground text-center">
                Click any price in the orderbook to set your limit
              </div>
            )}
          </div>
        )}

        {/* To Token Output */}
        <div className="rounded-xl bg-card3 p-3 mt-1">
          <div className="flex justify-between items-center text-[10px] text-muted-foreground mb-1.5">
            <span>{isLimitOrder ? "Buying" : "You Receive"}</span>
            <div className="flex items-center gap-1">
              <Wallet className="w-3 h-3" />
              <span>{formatNumberWithCommas(toTokenBalance)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 text-lg font-semibold text-muted-foreground">
              {form.orderValue === 0 ? (
                "0"
              ) : (swapQuote.isLoading || swapQuote.isDebouncing) && !wrapUnwrapOperation ? (
                <span className="animate-pulse">...</span>
              ) : expectedAmountOut > 0n ? (
                <span className="text-white">
                  {formatTokenAmount(expectedAmountOut, toToken.decimals, 6)}
                </span>
              ) : (
                "0"
              )}
            </div>
            {/* Token display - selectable in lite mode, follows URL token in pro mode */}
            {isLiteMode ? (
              <button
                onClick={() => setShowTokenSelector("to")}
                className="flex items-center gap-1.5 rounded-full bg-card2 px-2.5 py-1.5 hover:bg-card2/80 transition-colors text-xs"
              >
                {toToken.logoUrl && (
                  <img src={toToken.logoUrl} alt={toToken.symbol} className="w-5 h-5 rounded-full" />
                )}
                <span className="font-medium">{toToken.symbol}</span>
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-full bg-card2 px-2.5 py-1.5 text-xs">
                {toToken.logoUrl && (
                  <img src={toToken.logoUrl} alt={toToken.symbol} className="w-5 h-5 rounded-full" />
                )}
                <span className="font-medium">{toToken.symbol}</span>
              </div>
            )}
          </div>
        </div>

       

        {/* Kuru Margin Balance - Show when limit order mode is active */}
        {isLimitOrder && isLoggedIn && (
          <div className="rounded-xl bg-blue-500/10 border border-blue-500/20 p-3 mt-1">
            <div className="flex justify-between items-center text-[10px] mb-2">
              <span className="text-blue-400 font-medium flex items-center gap-1">
                <Banknote className="w-3 h-3" />
                Kuru Margin Balance
              </span>
              <button
                onClick={handleOpenMarginDeposit}
                className="text-blue-400 hover:text-blue-300 underline"
              >
                Manage
              </button>
            </div>
            <div className="flex justify-between items-center">
              <div>
                <div className="text-sm font-semibold">
                  {isLoadingMarginBalance ? (
                    <span className="animate-pulse">Loading...</span>
                  ) : (
                    `${formatTokenAmount(marginBalance, fromToken.decimals, 6)} ${fromToken.symbol}`
                  )}
                </div>
                {!hasEnoughMargin && form.orderValue > 0 && (
                  <div className="text-[10px] text-red-400 mt-0.5">
                    Need {formatTokenAmount(marginDeficit, fromToken.decimals, 6)} more
                  </div>
                )}
              </div>
              {!hasEnoughMargin && form.orderValue > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-xs h-7 border-blue-500/30 text-blue-400 hover:bg-blue-500/10"
                  onClick={handleOpenMarginDeposit}
                >
                  Deposit
                </Button>
              )}
            </div>
            {kuruMarket.data?.marketAddress ? (
              <div className="text-[10px] text-muted-foreground mt-2 pt-2 border-t border-border/30">
                <div className="flex justify-between">
                  <span>Market: {kuruBaseSymbol}/{kuruQuoteSymbol}</span>
                  {minOrderSize > 0 && (
                    <span className="text-blue-400">Min: {minOrderSize.toLocaleString()} {kuruBaseSymbol}</span>
                  )}
                </div>
                <div className="text-[9px] opacity-70">{kuruMarket.data.marketAddress.slice(0, 10)}...{kuruMarket.data.marketAddress.slice(-8)}</div>
              </div>
            ) : kuruMarket.isLoading ? (
              <div className="text-[10px] text-muted-foreground mt-2 pt-2 border-t border-border/30 animate-pulse">
                Finding {kuruBaseSymbol}/{kuruQuoteSymbol} market...
              </div>
            ) : (
              <div className="text-[10px] text-yellow-400 mt-2 pt-2 border-t border-border/30">
                No Kuru market for {kuruBaseSymbol}/{kuruQuoteSymbol}
              </div>
            )}
            {/* Minimum size warning */}
            {isBelowMinSize && (
              <div className="flex items-center gap-1.5 rounded bg-red-500/10 p-1.5 text-[10px] mt-2">
                <AlertCircle className="w-3 h-3 text-red-500 flex-shrink-0" />
                <span className="text-red-400">
                  Order size ({limitOrderSize.toFixed(2)} {kuruBaseSymbol}) below minimum ({minOrderSize.toLocaleString()} {kuruBaseSymbol})
                </span>
              </div>
            )}
          </div>
        )}

        {/* Swap/Limit Order Button */}
        <Button
          className={`w-full mt-3 h-10 text-sm font-semibold ${
            isLimitOrder
              ? "bg-blue-500 hover:bg-blue-600"
              : "bg-primary hover:bg-primary/90"
          }`}
          onClick={() => isLimitOrder ? handlePlaceLimitOrder() : setShowConfirmation(true)}
          disabled={
            aggregatorSwap.isLoading ||
            kuruLimitOrder.isLoading ||
            !hasBalance ||
            !isLoggedIn ||
            isLoadingBalances ||
            form.orderValue === 0 ||
            (isLimitOrder
              ? (!orderTypeStore.limitPrice || parseFloat(orderTypeStore.limitPrice) <= 0 || !kuruMarket.data?.marketAddress || !kuruMarket.data?.marketParams || isBelowMinSize)
              : ((swapQuote.isLoading && !wrapUnwrapOperation) || (!swapQuote.quote && !wrapUnwrapOperation))
            )
          }
        >
          {aggregatorSwap.isLoading || kuruLimitOrder.isLoading
            ? "Processing..."
            : isLoadingBalances
              ? "Loading..."
              : !isLoggedIn
                ? "Connect Wallet"
                : !hasBalance
                  ? `Insufficient ${fromToken.symbol}`
                  : form.orderValue === 0
                    ? "Enter Amount"
                    : isLimitOrder
                      ? (!orderTypeStore.limitPrice || parseFloat(orderTypeStore.limitPrice) <= 0)
                        ? "Enter Limit Price"
                        : kuruMarket.isLoading
                          ? "Finding Market..."
                          : !kuruMarket.data?.marketAddress
                            ? "No Kuru Market"
                            : isBelowMinSize
                              ? `Min ${minOrderSize.toFixed(2)} ${kuruBaseSymbol}`
                              : !hasEnoughMargin
                                ? "Deposit & Place Order"
                                : "Place Limit Order"
                      : (swapQuote.isLoading || swapQuote.isDebouncing) && !wrapUnwrapOperation
                        ? "Getting Quote..."
                        : !swapQuote.quote && !wrapUnwrapOperation
                          ? "No Route Found"
                          : wrapUnwrapOperation === 'wrap'
                            ? "Wrap"
                            : wrapUnwrapOperation === 'unwrap'
                              ? "Unwrap"
                              : "Swap"}
        </Button>

         {/* Quote Details - Different for Limit vs Market orders */}
        {isLimitOrder ? (
          // Limit Order Details
          orderTypeStore.limitPrice && parseFloat(orderTypeStore.limitPrice) > 0 && form.orderValue > 0 && (
            <div className="mt-2 rounded-lg bg-blue-500/10 border border-blue-500/20 p-2 text-[10px] space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Order Type</span>
                <span className="text-blue-400 font-medium">Limit Order</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Limit Rate</span>
                <span>1 {fromToken.symbol} = {formatSmartNumber(parseFloat(orderTypeStore.limitPrice))} {toToken.symbol}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sell Amount</span>
                <span>{formatSmartNumber(form.orderValue)} {fromToken.symbol}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Receive Amount</span>
                <span className="text-white font-medium">
                  {formatSmartNumber(form.orderValue * parseFloat(orderTypeStore.limitPrice))} {toToken.symbol}
                </span>
              </div>
              {swapQuote.quote && form.orderValue > 0 && (
                <div className="flex justify-between pt-1 border-t border-border/30">
                  <span className="text-muted-foreground">Market Rate</span>
                  <span className="text-muted-foreground">
                    1 {fromToken.symbol} = {formatSmartNumber(parseFloat(formatTokenAmount(swapQuote.quote.expectedAmountOut, toToken.decimals, 8)) / form.orderValue)} {toToken.symbol}
                  </span>
                </div>
              )}
            </div>
          )
        ) : (
          // Market Order Details
          (swapQuote.quote || wrapUnwrapOperation) && form.orderValue > 0 && (
            <div className="mt-2 rounded-lg bg-card3/50 p-2 text-[10px] space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Rate</span>
                <span>
                  1 {fromToken.symbol} = {wrapUnwrapOperation ? '1' : (parseFloat(formatTokenAmount(expectedAmountOut, toToken.decimals, 8)) / (form.orderValue || 1)).toFixed(6)} {toToken.symbol}
                </span>
              </div>
              {wrapUnwrapOperation ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Type</span>
                  <span className="text-green-500 font-medium">
                    {wrapUnwrapOperation === 'wrap' ? 'Wrap (1:1)' : 'Unwrap (1:1)'}
                  </span>
                </div>
              ) : (
                <>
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
                </>
              )}
            </div>
          )
        )}

        {/* Token Selector Modal - for "from" token, and "to" token in lite mode */}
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
          onConfirm={handleConfirmOrder}
          isLoading={aggregatorSwap.isLoading}
          orderDetails={{
            side: "buy",
            fromToken: {
              symbol: fromToken.symbol,
              amount: form.orderValue,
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

        {/* Kuru Margin Deposit/Withdraw Modal */}
        {marginToken && (
          <KuruMarginModal
            isOpen={showMarginModal}
            onClose={() => setShowMarginModal(false)}
            mode={marginModalMode}
            token={marginToken}
            walletBalance={fromTokenBalance}
            marginBalance={marginBalance}
            onSuccess={handleMarginSuccess}
          />
        )}

        {/* Warnings */}
        {priceImpact > 100 && (
          <div className="flex items-center gap-1.5 rounded-lg bg-red-500/10 p-2 text-xs mt-2">
            <AlertCircle className="w-3 h-3 text-red-500 flex-shrink-0" />
            <span className="text-red-400">High price impact: {(priceImpact / 100).toFixed(2)}%</span>
          </div>
        )}

        {swapQuote.error && (
          <div className="flex items-center gap-1.5 rounded-lg bg-yellow-500/10 p-2 text-xs mt-2">
            <AlertCircle className="w-3 h-3 text-yellow-500 flex-shrink-0" />
            <span className="text-yellow-400 truncate">{swapQuote.error.message || 'Quote error'}</span>
          </div>
        )}
      </div>
    </ErrorBoundary>
  )
})

export default BuySellForm
