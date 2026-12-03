"use client"

import { useEffect } from "react"

import { ErrorView } from "@/fusion/shell/ErrorView"

/** An error inside a Fusion page (`kind: page`). The shell stays: the user keeps the top bar and the tab bar. */
export default function FusionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[FusionError]", error)
  }, [error])
  return <ErrorView kind="page" onRetry={reset} detail={error?.message} />
}
