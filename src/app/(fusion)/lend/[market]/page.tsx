import type { Metadata } from "next"
import { Suspense } from "react"

import { LendDetailPage } from "@/fusion/sections/lend-detail"
import { safeDecode } from "@/fusion/shell/routes"

export const metadata: Metadata = { title: "Lend" }

/**
 * `market` is a reserve symbol (`tWMON2`) or a reserve address. The section canonicalises an address to the symbol
 * and shows "This market doesn't exist." for an unknown value.
 */
export default async function Page({ params }: { params: Promise<{ market: string }> }) {
  const { market } = await params
  return <Suspense fallback={null}><LendDetailPage market={safeDecode(market)} /></Suspense>
}
