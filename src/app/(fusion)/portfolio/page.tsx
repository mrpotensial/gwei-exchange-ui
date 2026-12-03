import type { Metadata } from "next"
import { Suspense } from "react"

import { PortfolioPage } from "@/fusion/sections/portfolio"

export const metadata: Metadata = { title: "Portfolio" }

export default function Page() {
  return <Suspense fallback={null}><PortfolioPage /></Suspense>
}
