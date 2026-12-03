import type { ReactNode } from "react"

import "../styles/fusion.css"

import { ServicesProvider } from "../data/ServicesProvider"
import { cn } from "../lib/cn"
import { fusionFontClass } from "../styles/fonts"
import { FusionShell } from "./FusionShell"

/**
 * Everything a Fusion screen needs around its content: the `fusion-root` element with the tokens and the fonts, the
 * services provider and the shell. The (fusion) layout and `not-found.tsx` use it. A server component: it loads the fonts.
 * Needs the root layout above it (query client, Turnkey, WebSocket).
 */
export function FusionFrame({ children }: { children: ReactNode }) {
  return (
    <div className={cn("fusion-root h-dvh w-full overflow-hidden", fusionFontClass)}>
      <ServicesProvider>
        <FusionShell>{children}</FusionShell>
      </ServicesProvider>
    </div>
  )
}
