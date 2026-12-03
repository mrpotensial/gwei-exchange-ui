"use client"

import type { ReactNode } from "react"

import { useMarketSummary, useNetwork, usePairStats } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { formatAmount, MISSING } from "@/fusion/lib/format"
import { LIVE_GREY } from "@/fusion/shell/ConnectionSignal"
import { ChangeBadge, Skeleton } from "@/fusion/ui"

import { heroPrice, pairRefOf, statVolume, usdcAddress, wmonAddress } from "../trade/lib"

/** Every card value uses the MON price style, so the five cards read as one row. */
const VALUE = "whitespace-nowrap text-[20px] font-bold leading-7 tracking-[-0.01em]"

function StatCard({ label, loading, wide, children }: { label: string; loading: boolean; wide?: boolean; children: ReactNode }) {
  if (loading) {
    return (
      <div role="status" aria-busy="true" aria-label={`Loading ${label.toLowerCase()}`} className="flex h-14 min-w-0 flex-col justify-center gap-2 rounded-fu-row bg-fu-panel px-3">
        <Skeleton w={wide ? 56 : 44} h={10} faint />
        <Skeleton w={wide ? 100 : 72} h={12} />
      </div>
    )
  }
  return (
    <div className="flex h-14 min-w-0 flex-col overflow-hidden rounded-fu-row bg-fu-panel px-2 pt-2 min-[1280px]:px-3">
      <span className="whitespace-nowrap text-fu-13 leading-4 text-fu-text-2">{label}</span>
      {children}
    </div>
  )
}

export function MarketsStats({ desktop = false }: { desktop?: boolean }) {
  const network = useNetwork()
  const summary = useMarketSummary()
  const mon = usePairStats(pairRefOf(wmonAddress(network), usdcAddress(network)))
  const volume = statVolume(summary.data?.volume24h)
  const swaps = formatAmount(summary.data?.swaps24h, { maxDecimals: 0 })
  const price = heroPrice(mon.data?.price)
  const change = mon.data?.change24h

  if (!desktop) {
    // Hero card (owner pick, 28 Nov): MON price large on the left, 24h volume and swaps stacked on the right.
    return (
      <section
        aria-label="Market stats"
        aria-busy={summary.isPending || mon.isPending || undefined}
        className="mt-3 flex min-w-0 flex-none items-center justify-between gap-3 rounded-fu-panel bg-fu-panel px-3.5 py-3"
      >
        <div className="min-w-0">
          <div className="text-fu-12 leading-4 text-fu-text-2">MON price</div>
          {mon.isPending ? (
            <Skeleton w={140} h={20} className="mt-1.5" />
          ) : (
            <div className="mt-0.5 flex min-w-0 items-center gap-2">
              <span className={cn("truncate text-[22px] font-extrabold leading-7 tracking-[-0.01em] tabular-nums", LIVE_GREY)}>
                {price.prefix}{price.head}{price.tail}
              </span>
              {change != null ? <ChangeBadge value={change} size="md" /> : mon.data?.price ? <span className="text-fu-text-2">{MISSING}</span> : null}
            </div>
          )}
        </div>
        <div className="flex-none text-right text-fu-13 leading-6 text-fu-text-2 tabular-nums">
          {summary.isPending ? (
            <div className="flex flex-col items-end gap-2">
              <Skeleton w={96} h={12} />
              <Skeleton w={84} h={12} />
            </div>
          ) : (
            <>
              <div><span className="mr-1 text-fu-15 font-bold text-fu-text">{volume}</span>24h vol</div>
              <div><span className="mr-1 text-fu-15 font-bold text-fu-text">{swaps}</span>swaps</div>
            </>
          )}
        </div>
      </section>
    )
  }

  return (
    <section aria-label="Market stats" className="mb-2 grid h-[72px] flex-none grid-cols-5 gap-2 rounded-fu-panel p-2">
      <StatCard label="24h volume" loading={summary.isPending}>
        <span className={VALUE}>{volume}</span>
      </StatCard>
      <StatCard label="24h swaps" loading={summary.isPending}>
        <span className={VALUE}>{swaps}</span>
      </StatCard>
      <StatCard label="MON price" loading={mon.isPending} wide>
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={cn("truncate text-[20px] font-bold leading-7 tracking-[-0.01em]", LIVE_GREY)}>
            {price.prefix}{price.head}{price.tail && <span className="text-fu-text-2">{price.tail}</span>}
          </span>
          {change != null ? <ChangeBadge value={change} size="md" /> : mon.data?.price && <span className={VALUE}>{MISSING}</span>}
        </div>
      </StatCard>
      <StatCard label="Tokens listed" loading={summary.isPending}>
        <span className={VALUE}>{formatAmount(summary.data?.tokenCount, { maxDecimals: 0 })}</span>
      </StatCard>
      <StatCard label="Trading pairs" loading={summary.isPending}>
        <span className={VALUE}>{formatAmount(summary.data?.pairCount, { maxDecimals: 0 })}</span>
      </StatCard>
    </section>
  )
}
