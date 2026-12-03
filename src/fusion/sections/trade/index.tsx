"use client"

/**
 * Trade section (STE-80, docs/frontend/11-trade.md). `/trade/[base]`: Pro (chart, order book, order ticket, account tables) and
 * Lite (swap card), desktop and mobile. This file resolves the pair from the link, picks the layout and the state:
 * loading, pair not found, unknown token. Everything else is in the files next to it.
 */
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo } from "react"

import { useNetwork, usePairStats, usePairStream, useToken, useTradeView, type Address } from "@/fusion/data"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { useRememberPair } from "@/fusion/state/trade"

import { useMounted } from "./hooks"
import { PairNotFound } from "./NotFound"
import { pairRefOf, resolveQuote, wmonAddress, usdcAddress } from "./lib"
import { TradeDesktop } from "./TradeDesktop"
import { TradeMobile } from "./TradeMobile"

export { PairNotFound as TradeInvalid } from "./NotFound"

/** `/trade/[base]`. `base` is a valid token address. Reads `quote`, `view`, `from`, `tab`, `hsub` with `useSearchParams()`. */
export function TradePage({ base }: { base: Address }) {
  const mounted = useMounted()
  const desktop = useIsDesktop()
  const router = useRouter()
  const params = useSearchParams()
  const network = useNetwork()
  const { set: setView } = useTradeView()
  const remember = useRememberPair()

  const quote = resolveQuote(base, params.get("quote"), network)
  const pair = useMemo(() => pairRefOf(base, quote), [base, quote])
  const from = params.get("from")
  const litePair = useMemo(() => (from && /^0x[0-9a-fA-F]{40}$/.test(from) ? pairRefOf(base, from as Address) : pair), [from, base, pair])
  const wmon = useMemo(() => pairRefOf(wmonAddress(network), usdcAddress(network)), [network])

  const stats = usePairStats(pair)
  usePairStream(pair)
  const token = useToken(base)

  // `?view=lite|pro` is an entry hint: it goes to the device store and leaves the URL.
  const hint = params.get("view")
  useEffect(() => {
    if (hint !== "lite" && hint !== "pro") return
    setView(hint)
    const next = new URLSearchParams(params.toString())
    next.delete("view")
    const qs = next.toString()
    router.replace(qs ? `/trade/${base}?${qs}` : `/trade/${base}`, { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint])

  const data = stats.data && stats.data.pair.base.address.toLowerCase() === base.toLowerCase() ? stats.data : undefined
  useEffect(() => {
    if (data) remember(pair)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.pair.base.address, data?.pair.quote.address])

  if (!mounted) return <div className="min-h-0 flex-1" aria-busy="true" aria-label="Loading Trade"><h1 className="sr-only">Trade</h1></div>

  const notFound = stats.isError && (stats.error as { code?: string } | null)?.code === "not_found"
  if (notFound) return <PairNotFound address={base} />

  const loading = !data && !stats.isError
  const unknown = token.isSuccess && token.data === null
  const props = {
    base,
    pair,
    litePair,
    wmon,
    stats: data,
    loading,
    unknown,
    token: data?.pair.base ?? null,
  }
  return (
    <>
      <h1 className="sr-only">Trade</h1>
      {desktop ? <TradeDesktop {...props} /> : <TradeMobile {...props} initialTables={!!params.get("tab")} />}
    </>
  )
}
