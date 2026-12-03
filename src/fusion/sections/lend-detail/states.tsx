"use client"

import { Button, ErrorState, Skeleton } from "@/fusion/ui"

import { NotFound } from "./MobileDetail"

/** Desktop skeleton: the same layout as the loaded page (N-Lend-Detail-Loading). */
export function DesktopLoading() {
  return (
    <div aria-busy="true" aria-label="Loading market" className="hidden min-h-0 flex-1 gap-2 lg:flex">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex h-[124px] flex-none flex-col justify-between rounded-fu-panel bg-fu-panel px-5 py-4">
          <div className="flex h-14 items-center gap-8">
            <Skeleton circle w={36} />
            <Skeleton w={140} h={20} />
            <Skeleton w={96} h={32} />
            <Skeleton w={96} h={32} />
          </div>
          <div className="flex h-6 items-center gap-4">
            <Skeleton w={100} />
            <Skeleton w={240} h={6} />
            <div className="flex-1" />
            <Skeleton w={300} />
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
          <div className="flex flex-none gap-2">
            <Skeleton w={72} h={32} />
            <Skeleton w={120} h={32} />
            <Skeleton w={120} h={32} />
          </div>
          <div className="min-h-0 flex-1 rounded-fu-block bg-fu-chip-faint" />
        </div>
      </div>
      <aside aria-hidden="true" className="flex min-h-0 w-[360px] flex-none flex-col gap-2">
        <div className="flex h-[188px] flex-none flex-col justify-around rounded-fu-panel bg-fu-panel p-4">
          <Skeleton w={120} h={16} />
          <Skeleton w="100%" />
          <Skeleton w="100%" />
          <Skeleton w="60%" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
          <Skeleton w="100%" h={44} />
          <Skeleton w="100%" h={84} className="rounded-fu-block" />
          <Skeleton w="100%" h={32} faint />
          <div className="flex-1" />
          <Skeleton w="100%" h={48} />
        </div>
      </aside>
    </div>
  )
}

/** Desktop message in a panel: "Couldn’t load tWMON2." with "Try again", or "This market doesn’t exist." with "Back to Lend". */
export function DesktopMessage({ symbol, kind, onRetry }: { symbol: string; kind: "error" | "notfound"; onRetry: () => void }) {
  return (
    <section aria-label={kind === "error" ? "Market failed to load" : "Market not found"} className="hidden min-w-0 flex-1 items-center justify-center rounded-fu-panel bg-fu-panel lg:flex">
      {kind === "error" ? (
        <ErrorState variant="page" titleAs="h2" title={`Couldn’t load ${symbol}.`} action={<Button variant="secondary" onClick={onRetry}>Try again</Button>} />
      ) : (
        <NotFound desktop />
      )}
    </section>
  )
}
