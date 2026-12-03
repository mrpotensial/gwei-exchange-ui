"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useEffect } from "react"

import { useNetwork } from "@/fusion/data"
import { NETWORK_KEY, WMON_ADDRESSES } from "@/fusion/lib/constants"
import { useLastPair } from "@/fusion/state/trade"
import { tradePath } from "@/fusion/shell/routes"

/**
 * `/trade` opens the last pair of this device, or WMON / USDC. The route has no content of its own.
 * Other query values (`view`, `tab`, `from`, `hsub`) go along. `quote` comes from the last pair when the link has none.
 */
export function TradeRedirect() {
  const router = useRouter()
  const params = useSearchParams()
  const network = useNetwork()
  const { pair, ready } = useLastPair()

  useEffect(() => {
    if (!ready) return
    const base = pair?.base ?? WMON_ADDRESSES[NETWORK_KEY[network]]
    const next = new URLSearchParams(params.toString())
    if (!next.has("quote") && pair?.quote) next.set("quote", pair.quote)
    const path = tradePath(base)
    const qs = next.toString()
    router.replace(qs ? `${path}?${qs}` : path)
  }, [ready, pair, network, params, router])

  return <div className="min-h-0 flex-1" aria-busy="true" aria-label="Opening Trade" />
}
