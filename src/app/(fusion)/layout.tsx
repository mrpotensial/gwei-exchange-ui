import type { Metadata } from "next"

import { FusionFrame } from "@/fusion/shell/FusionFrame"

export const metadata: Metadata = {
  title: { default: "Gwei", template: "%s | Gwei" },
}

/**
 * Layout of every Fusion route: fonts and tokens (`fusion-root`), the services provider and the shell.
 * A page that reads its query with `useSearchParams()` wraps its section in `<Suspense>` itself (a production build needs it).
 * The Suspense sits in the page and not here, so `redirect()` and `notFound()` in a page still set the HTTP status.
 */
export default function FusionLayout({ children }: { children: React.ReactNode }) {
  return <FusionFrame>{children}</FusionFrame>
}
