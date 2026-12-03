import type { Metadata } from "next"
import { Suspense } from "react"

import { AuthReturnPage } from "@/fusion/sections/login"

export const metadata: Metadata = { title: "Signing you in", robots: { index: false, follow: false } }

/** Where an OAuth redirect returns (Safari and mobile). The shell shows no chrome on this path. */
export default function Page() {
  return <Suspense fallback={null}><AuthReturnPage /></Suspense>
}
