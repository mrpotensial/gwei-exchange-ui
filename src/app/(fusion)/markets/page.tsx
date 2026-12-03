import type { Metadata } from "next"
import { Suspense } from "react"

import { MarketsPage } from "@/fusion/sections/markets"

export const metadata: Metadata = { title: "Markets" }

export default function Page() {
  return <Suspense fallback={null}><MarketsPage /></Suspense>
}
