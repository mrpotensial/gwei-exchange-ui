import type { Metadata } from "next"
import { Suspense } from "react"

import { LendPage } from "@/fusion/sections/lend"

export const metadata: Metadata = { title: "Lend" }

export default function Page() {
  return <Suspense fallback={null}><LendPage /></Suspense>
}
