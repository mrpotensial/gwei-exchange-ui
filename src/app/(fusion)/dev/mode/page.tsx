import { notFound } from "next/navigation"
import { Suspense } from "react"

import { ModeSwitch } from "./switch"

/** Development only: set the data mode and scenarios from a link, then open a page. 404 in a production build. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound()
  return (
    <Suspense>
      <ModeSwitch />
    </Suspense>
  )
}
