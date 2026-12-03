import { notFound } from "next/navigation"
import { Suspense } from "react"

import { TicketDev } from "@/fusion/sections/ticket/dev"

export const metadata = { title: "Ticket states", robots: { index: false, follow: false } }

/** Development page for the ticket section. Query: `layout`, `mode`, `base`, `quote`, `toast`. A production build returns 404. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound()
  return (
    <Suspense fallback={null}>
      <TicketDev />
    </Suspense>
  )
}
