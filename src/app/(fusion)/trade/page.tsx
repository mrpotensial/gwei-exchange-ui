import type { Metadata } from "next"
import { Suspense } from "react"

import { TradeRedirect } from "./TradeRedirect"

export const metadata: Metadata = { title: "Trade" }

export default function Page() {
  return <Suspense fallback={null}><TradeRedirect /></Suspense>
}
