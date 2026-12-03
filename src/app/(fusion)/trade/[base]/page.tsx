import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { isAddress } from "viem"

import { ESSENTIAL_TOKENS, WMON_ADDRESSES } from "@/config/tokens"
import { TradeInvalid, TradePage } from "@/fusion/sections/trade"
import type { Address } from "@/fusion/data/types"
import { safeDecode } from "@/fusion/shell/routes"

export const metadata: Metadata = { title: "Trade" }

/**
 * A registry symbol (`/trade/WMON`) that the app knows. Mainnet addresses first, then Testnet.
 * `MON` has no pair of its own: it opens WMON, the pair that MON trades through.
 */
function addressForSymbol(symbol: string): Address | null {
  const wanted = symbol.toLowerCase()
  if (wanted === "mon") return WMON_ADDRESSES["monad-mainnet"] as Address
  for (const network of ["monad-mainnet", "monad-testnet"] as const) {
    const tokens = ESSENTIAL_TOKENS[network] ?? {}
    const hit = Object.values(tokens).find((t) => t.symbol.toLowerCase() === wanted && !t.isNative)
    if (hit) return hit.address as Address
  }
  return null
}

type SearchParams = Record<string, string | string[] | undefined>

function queryString(searchParams: SearchParams): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams)) {
    if (Array.isArray(value)) value.forEach((v) => q.append(key, v))
    else if (value !== undefined) q.set(key, value)
  }
  const s = q.toString()
  return s ? `?${s}` : ""
}

/**
 * `/trade/[base]`. `base` is a token address (40 hex digits, any case). A registry symbol redirects to its address.
 * Anything else shows the "Invalid token address" page: it needs the text, so it is not `notFound()`.
 */
export default async function Page({ params, searchParams }: { params: Promise<{ base: string }>; searchParams: Promise<SearchParams> }) {
  const { base: raw } = await params
  const base = safeDecode(raw)
  if (isAddress(base, { strict: false })) {
    return (
      <Suspense fallback={null}>
        <TradePage base={base as Address} />
      </Suspense>
    )
  }
  const mapped = addressForSymbol(base)
  if (mapped) redirect(`/trade/${mapped}${queryString(await searchParams)}`)
  return <TradeInvalid address={base} />
}
