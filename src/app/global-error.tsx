"use client"

import "@/styles/globals.css"
import "@/fusion/styles/fusion.css"

import { useEffect } from "react"

import { cn } from "@/fusion/lib/cn"
import { ErrorView } from "@/fusion/shell/ErrorView"
import { fusionFontClass } from "@/fusion/styles/fonts"

/**
 * The app shell itself failed (`kind: fatal`). This file replaces the root layout, so it has its own html and body.
 * Only the logo and the centre block show: no top bar, no status bar, no tab bar, and no provider.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[GlobalError]", error)
  }, [error])
  return (
    <html lang="en" className="dark">
      <body className={cn("m-0 bg-fu-ground", fusionFontClass)}>
        <div className="fusion-root flex h-dvh w-full flex-col overflow-hidden">
          <ErrorView kind="fatal" onRetry={reset} detail={error?.message} />
        </div>
      </body>
    </html>
  )
}
