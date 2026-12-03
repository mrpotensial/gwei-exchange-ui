"use client"

import React, { useEffect, useCallback } from "react"
import { observer } from "mobx-react-lite"
import { Droplets, RefreshCw, Loader2, ExternalLink } from "lucide-react"
import { TokenImage } from "@/components/ui/token-image"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import LoginRequired from "@/components/LoginRequired"
import { useFaucet } from "@/hooks/useFaucet"
import { FaucetToken } from "@/config/faucet"
import { cn } from "@/lib/utils"

function FaucetTokenCard({
  token,
  balance,
  isMinting,
  onMint,
}: {
  token: FaucetToken
  balance?: { formatted: string }
  isMinting: boolean
  onMint: () => void
}) {
  const balanceNum = parseFloat(balance?.formatted || "0")
  const valueUSD = balanceNum * token.priceUSD

  return (
    <Card className="bg-[#16161a] border-white/10 hover:border-white/20 transition-colors">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="relative flex-shrink-0">
              <TokenImage
                src={token.logoUrl}
                symbol={token.symbol}
                address={token.address}
                size={36}
              />
            </div>
            <div>
              <div className="font-semibold text-white text-sm">{token.symbol}</div>
              <div className="text-xs text-neutral-400">{token.name}</div>
            </div>
          </div>
          <Badge
            variant="outline"
            className={cn(
              "text-[10px] px-1.5 py-0 border-0",
              token.category === "stablecoin"
                ? "bg-green-500/10 text-green-400"
                : "bg-blue-500/10 text-blue-400"
            )}
          >
            {token.category === "stablecoin" ? "Stable" : "Crypto"}
          </Badge>
        </div>

        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Per Claim</div>
            <div className="text-sm font-medium text-white">
              {token.mintAmount} {token.symbol}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-neutral-500 uppercase tracking-wider">Your Balance</div>
            <div className="text-sm font-medium text-white">
              {balanceNum > 0
                ? `${balanceNum < 0.001 ? "<0.001" : Number(balanceNum.toFixed(4)).toLocaleString()}`
                : "0"}
            </div>
            {valueUSD > 0 && (
              <div className="text-[10px] text-neutral-500">
                ~${valueUSD < 0.01 ? "<0.01" : valueUSD.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </div>
            )}
          </div>
        </div>

        <Button
          onClick={onMint}
          disabled={isMinting}
          variant="default"
          className="w-full h-8 text-xs"
        >
          {isMinting ? (
            <>
              <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
              Claiming...
            </>
          ) : (
            <>
              <Droplets className="h-3 w-3 mr-1.5" />
              Claim {token.mintAmount} {token.symbol}
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  )
}

const FaucetContent = observer(function FaucetContent() {
  const {
    tokens,
    balances,
    isLoadingBalances,
    mintingToken,
    mint,
    refreshBalances,
    isConnected,
  } = useFaucet()

  useEffect(() => {
    if (isConnected) {
      refreshBalances()
    }
  }, [isConnected, refreshBalances])

  const stablecoins = tokens.filter((t) => t.category === "stablecoin")
  const cryptoTokens = tokens.filter((t) => t.category === "crypto")

  return (
    <div className="mx-auto max-w-4xl px-2 md:px-4 py-4">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Droplets className="h-5 w-5 text-blue-400" />
            <h1 className="text-lg font-bold text-white">Test Token Faucet</h1>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={refreshBalances}
            disabled={isLoadingBalances}
            className="text-neutral-400 hover:text-white h-8"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", isLoadingBalances && "animate-spin")} />
            Refresh
          </Button>
        </div>
        <p className="text-sm text-neutral-400">
          Claim free test tokens to use with the Gwei Lending Protocol. These tokens have no real value and are for testing purposes only.
        </p>
      </div>

      {/* Info Banner */}
      <div className="mb-6 rounded-lg bg-blue-500/5 border border-blue-500/10 p-3">
        <p className="text-xs text-blue-300/80">
          Tokens are minted directly to your wallet on Monad. You can use them to supply, borrow, and test
          all lending protocol features. Each claim mints a fixed amount per token.
        </p>
      </div>

      {/* Stablecoins Section */}
      <div className="mb-6">
        <h2 className="text-sm font-semibold text-neutral-300 mb-3 flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-green-400" />
          Stablecoins
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {stablecoins.map((token) => (
            <FaucetTokenCard
              key={token.symbol}
              token={token}
              balance={balances.get(token.symbol)}
              isMinting={mintingToken === token.symbol}
              onMint={() => mint(token)}
            />
          ))}
        </div>
      </div>

      {/* Crypto Section */}
      <div className="mb-6">
        <h2 className="text-sm font-semibold text-neutral-300 mb-3 flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-blue-400" />
          Crypto Assets
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cryptoTokens.map((token) => (
            <FaucetTokenCard
              key={token.symbol}
              token={token}
              balance={balances.get(token.symbol)}
              isMinting={mintingToken === token.symbol}
              onMint={() => mint(token)}
            />
          ))}
        </div>
      </div>

      {/* Footer Info */}
      <div className="text-center py-4 border-t border-white/5">
        <p className="text-xs text-neutral-500">
          Need MON for gas fees?{" "}
          <a
            href="https://faucet.monad.xyz"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:text-blue-300 inline-flex items-center gap-0.5"
          >
            Monad Faucet <ExternalLink className="h-3 w-3" />
          </a>
        </p>
      </div>
    </div>
  )
})

export default function FaucetPage() {
  return (
    <LoginRequired
      className="min-h-[75vh]"
      title="Sign in to claim tokens"
      description="Connect your wallet to claim free test tokens for the Gwei Lending Protocol."
    >
      <FaucetContent />
    </LoginRequired>
  )
}
