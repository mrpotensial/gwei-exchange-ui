import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"

import { FaucetPage } from "@/fusion/sections/faucet"
import { getMode } from "@/fusion/data/registry"

export const metadata: Metadata = { title: "Faucet" }

/** `NEXT_PUBLIC_FAUCET_ENABLED=false` (or `faucet=off` in `NEXT_PUBLIC_FUSION_DATA`) turns the route into not found. */
export default function Page() {
  if (getMode("faucet") === "off") notFound()
  return <Suspense fallback={null}><FaucetPage /></Suspense>
}
