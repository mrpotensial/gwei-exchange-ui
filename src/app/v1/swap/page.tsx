"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { Skeleton } from "@/components/ui/skeleton"
import SwapForm from "./SwapForm"

function SwapContent() {
  const searchParams = useSearchParams()
  const fromToken = searchParams.get("from") || undefined
  const toToken = searchParams.get("to") || undefined

  return (
    <div className="min-h-[calc(100vh-200px)] flex items-center justify-center p-4">
      <SwapForm initialFromToken={fromToken} initialToToken={toToken} />
    </div>
  )
}

export default function SwapPage() {
  return (
    <Suspense fallback={
      <div className="min-h-[calc(100vh-200px)] flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="rounded-2xl bg-card2 p-4 shadow-xl">
            <Skeleton className="h-8 w-24 mb-4" />
            <Skeleton className="h-32 w-full rounded-xl mb-2" />
            <Skeleton className="h-10 w-10 mx-auto rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl mt-2" />
            <Skeleton className="h-12 w-full rounded-xl mt-4" />
          </div>
        </div>
      </div>
    }>
      <SwapContent />
    </Suspense>
  )
}
