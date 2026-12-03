"use client"

/**
 * Faucet controller: rows, gas state, refresh, cooldown clock and the claim with its toasts. One instance per page.
 * Both layouts (desktop cards, mobile rows) read the same object.
 *
 * - One claim runs at a time (one session key signs, so two claims would race on the nonce). While it runs the other
 *   claim buttons stay on and ignore clicks. The running card reads "Claiming".
 * - Success toast "Claimed 1,000 tUSDC2" with "View on explorer". Failure toast "Claim failed" with "Retry".
 *   Claims run on Monad Mainnet (chain 143) whatever the network chip says, so the explorer link is the Mainnet one.
 */
import { useCallback, useEffect, useRef, useState } from "react"

import { useClaim, useFaucetAvailability, useFaucetGas, useFaucetTokens, type FaucetRow, type TxOutcome, type TxPlan } from "@/fusion/data"
import { explorerTxUrl } from "@/fusion/lib/constants"
import { formatAmount } from "@/fusion/lib/format"
import { toast } from "@/fusion/ui"

import { failedLine, groupRows, reasonFor, staticRows, type FaucetGroups } from "./model"

const TOAST_ID = "faucet-claim"

function symbolOf(plan: TxPlan | null, fallback: string | null): string | null {
  const s = plan?.meta?.symbol
  return typeof s === "string" ? s : fallback
}

function amountOf(plan: TxPlan | null, fallback: string): string {
  const a = plan?.meta?.amount
  return typeof a === "string" ? a : fallback
}

export interface FaucetController {
  /** `true` while the first read runs. A wallet with no address yet is not loading: the balance shows the dash. */
  loading: boolean
  /** The first read failed. */
  failed: boolean
  groups: FaucetGroups
  /** `false` shows the `noGas` banner and "Needs MON for gas". */
  hasGas: boolean
  /** MON in the wallet (decimal string) when known. */
  native: string | undefined
  /** `true` on Testnet: the tokens live on Mainnet. */
  testnet: boolean
  /** The symbol that is being claimed now. */
  claiming: string | null
  /** The refresh icon turns. */
  refreshing: boolean
  now: number
  claim: (symbol: string) => void
  refresh: () => void
}

export function useFaucet(): FaucetController {
  const tokens = useFaucetTokens()
  const gas = useFaucetGas()
  const availability = useFaucetAvailability()
  const [claiming, setClaiming] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const rowsRef = useRef<FaucetRow[]>([])
  rowsRef.current = tokens.data ?? []
  const lastSymbol = useRef<string | null>(null)
  const claimRef = useRef<(symbol: string) => void>(() => undefined)
  // A claim that was sent but did not confirm in time. It may still land, so claiming the same token again waits on its
  // known hash (no new signature) instead of sending a second claim.
  const pendingSymbol = useRef<string | null>(null)

  const rowOf = (symbol: string | null): FaucetRow | undefined => rowsRef.current.find((r) => r.symbol === symbol)

  const run = useClaim({
    onSettled: (outcome: TxOutcome, plan: TxPlan) => {
      setClaiming(null)
      const symbol = symbolOf(plan, lastSymbol.current) ?? "token"
      pendingSymbol.current = outcome.kind === "pending" ? symbol : null
      const amount = amountOf(plan, rowOf(symbol)?.claimAmount ?? "0")
      if (outcome.kind === "success") {
        const hash = outcome.txHashes[outcome.txHashes.length - 1]
        const shown = formatAmount(amount, { maxDecimals: 4 })
        toast.success({
          id: TOAST_ID,
          title: `Claimed ${shown} ${symbol}`,
          // G-Faucet: a pill at the bottom centre, above the status bar, with a close icon and no bar.
          layout: "pill",
          placement: "bottom-centre",
          dismissible: true,
          countdown: false,
          actions: hash ? [{ label: "View on explorer", href: explorerTxUrl("mainnet", hash), external: true }] : [],
        })
        return
      }
      if (outcome.kind === "pending") {
        toast.error({
          id: TOAST_ID,
          title: "Claim is still confirming",
          placement: "bottom-centre",
          line: "The network has not confirmed it yet. Check the transaction on the explorer.",
          actions: [
            { label: "Check status", onClick: () => claimRef.current(symbol) },
            { label: "View on explorer", href: explorerTxUrl("mainnet", outcome.txHash), external: true },
          ],
        })
        return
      }
      const code = outcome.kind === "rejected" ? "user_rejected" : outcome.error.code
      toast.error({
        id: TOAST_ID,
        title: "Claim failed",
        placement: "bottom-centre",
        line: failedLine({ symbol, amount }, reasonFor(code)),
        actions: [{ label: "Retry", onClick: () => claimRef.current(symbol) }],
      })
    },
  })

  // The plan could not be built (no MON, cooldown): nothing was signed.
  const buildError = run.buildError
  useEffect(() => {
    if (!buildError) return
    setClaiming(null)
    const symbol = lastSymbol.current ?? "token"
    toast.error({
      id: TOAST_ID,
      title: "Claim failed",
      placement: "bottom-centre",
      line: failedLine({ symbol, amount: rowOf(symbol)?.claimAmount ?? "0" }, reasonFor(buildError.code)),
      actions: buildError.code === "rate_limited" ? [] : [{ label: "Retry", onClick: () => claimRef.current(symbol) }],
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildError])

  const claim = useCallback(
    (symbol: string) => {
      if (run.isRunning) return
      lastSymbol.current = symbol
      setClaiming(symbol)
      toast.dismiss(TOAST_ID)
      if (pendingSymbol.current === symbol) {
        // Resume the pending claim on its known hash.
        void run.retry().then((outcome) => {
          if (outcome !== null) return
          pendingSymbol.current = null
          setClaiming(null)
        })
        return
      }
      pendingSymbol.current = null
      void run.start({ symbol })
    },
    // `run.start` keeps its identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [run.isRunning, run.start, run.retry],
  )
  claimRef.current = claim

  const refetchTokens = tokens.refetch
  const refetchGas = gas.refetch
  const refresh = useCallback(() => {
    setRefreshing(true)
    void Promise.allSettled([refetchTokens(), refetchGas()]).finally(() => setRefreshing(false))
  }, [refetchTokens, refetchGas])

  // The cooldown clock ticks once a second, and only while a token waits.
  const waiting = (tokens.data ?? []).some((r) => r.nextClaimAt !== null && r.nextClaimAt > now)
  useEffect(() => {
    setNow(Date.now())
    if (!waiting) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [waiting])

  return {
    loading: tokens.isLoading,
    failed: tokens.isError && !tokens.data,
    groups: groupRows(tokens.data ?? staticRows()),
    hasGas: gas.data?.hasGas !== false,
    native: gas.data?.nativeBalance,
    testnet: !availability.availableOnNetwork,
    claiming,
    refreshing: refreshing || tokens.isLoading,
    now,
    claim,
    refresh,
  }
}
