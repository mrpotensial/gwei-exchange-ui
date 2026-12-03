import { notFound } from "next/navigation"
import { Suspense } from "react"

import { LimitHarness } from "@/fusion/sections/limit/harness"

export const metadata = { title: "Limit section", robots: { index: false, follow: false } }

/** Development harness of the limit section (tables, funds, toasts in every state). A production build returns 404. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound()
  return (
    <Suspense fallback={null}>
      <LimitHarness />
    </Suspense>
  )
}
