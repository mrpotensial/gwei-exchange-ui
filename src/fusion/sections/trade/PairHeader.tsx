"use client"

/**
 * Pair header: the desktop strip (F-Trade) and the mobile header with the price block (F-Trade-Mobile).
 * "Loading pair" skeletons while the pair loads (N-Trade-Loading). A value with no source is the dash (U+2013).
 */
import { useRouter } from "next/navigation"
import { useCallback } from "react"

import { useIsWatched, useNetwork, useToggleWatch, useTradeView, type Address, type PairStats } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { MISSING } from "@/fusion/lib/format"
import { tradePath } from "@/fusion/shell/routes"
import { overlays } from "@/fusion/state/overlays"
import { LIVE_GREY } from "@/fusion/shell"
import { ChangeBadge, IconButton, IconStar, PairIcon, Skeleton } from "@/fusion/ui"

import { useTicketLocked } from "../ticket"
import { heroPrice, isDollarQuote, statPrice, statVolume, symbolText, usdcAddress } from "./lib"

export interface PairHeaderProps {
  base: Address
  stats: PairStats | undefined
  loading: boolean
}

/**
 * @deprecated The pair title no longer opens the pair select: you change tokens in the order ticket. Kept with the pair select
 * (`pairSelect.tsx`) so it can come back. Do not add new callers.
 */
export function usePairSwitcher(base: Address) {
  const router = useRouter()
  const network = useNetwork()
  return useCallback(() => {
    // The button toggles the picker. A press on it does not count as an outside click of the popover.
    if (overlays.isOpen("pairSelect")) {
      overlays.close("pairSelect")
      return
    }
    overlays.open("pairSelect", {
      base,
      onSelect: (pair) => {
        const quote = pair.quote.toLowerCase() === usdcAddress(network) ? null : pair.quote
        router.push(tradePath(pair.base, { quote }))
      },
    })
  }, [base, network, router])
}

/** The avatar letters: an unknown token (placeholder symbol) shows "?" as the boards do. */
function iconSymbol(symbol: string | undefined): string {
  return !symbol || (symbol === "[TOKEN]" || symbol === "[SYM]") ? "?" : symbol
}

function pairLabel(stats: PairStats | undefined): string {
  if (!stats) return ""
  return `${symbolText(stats.pair.base.symbol, stats.pair.base.address)} / ${symbolText(stats.pair.quote.symbol, stats.pair.quote.address)}`
}

// ---------------------------------------------------------------------------------------------------------------
// Desktop
// ---------------------------------------------------------------------------------------------------------------
function Tile({ label, grow, children, className }: { label: string; grow: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex h-14 min-w-0 flex-col overflow-hidden rounded-fu-row bg-fu-panel px-2 pt-2 min-[1280px]:px-3", className)} style={{ flex: grow }}>
      <span className="whitespace-nowrap text-fu-13 leading-4 text-fu-text-2">{label}</span>
      {children}
    </div>
  )
}

const VALUE = "whitespace-nowrap text-fu-16 font-semibold leading-6"

export function PairHeaderDesktop({ base, stats, loading, panelOpen, onTogglePanel }: PairHeaderProps & { panelOpen: boolean; onTogglePanel: () => void }) {
  const label = pairLabel(stats)
  const hero = heroPrice(stats?.price, stats?.pair.quote.symbol)
  const currency = isDollarQuote(stats?.pair.quote.symbol) ? "$" : ""
  return (
    <section aria-label="Pair" className="flex h-[72px] flex-none items-center gap-2 rounded-fu-panel p-2">
      {loading ? (
        <div role="status" aria-busy="true" aria-label="Loading pair" className="flex min-w-0 flex-1 items-center gap-2">
          <div className="flex h-14 flex-none items-center gap-2 px-3">
            <Skeleton circle w={36} />
            <Skeleton w={120} h={14} />
          </div>
          <div className="flex min-w-0 flex-1 gap-2">
            {[1.5, 1.1, 1, 1, 1].map((g, i) => (
              <div key={i} className="flex h-14 min-w-0 flex-col justify-center gap-2 rounded-fu-row bg-fu-panel px-3" style={{ flex: `${g} 1 0` }}>
                <Skeleton w={i === 0 ? 56 : 44} h={10} faint />
                <Skeleton w={i === 0 ? 100 : 72} h={12} />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* The pair title is a label: you change tokens in the order ticket (the pair select is deprecated). */}
          <div className="flex h-14 flex-none items-center gap-2 whitespace-nowrap px-3 text-fu-18 font-bold tracking-[-0.01em] text-fu-text">
            <PairIcon base={{ symbol: iconSymbol(stats?.pair.base.symbol), src: stats?.pair.base.logoUrl }} size={36} />
            {label}
          </div>
          <div className="flex min-w-0 flex-1 gap-2">
            <Tile label="Price" grow="1.5 1 0">
              <span className={cn("whitespace-nowrap text-[20px] font-bold leading-7 tracking-[-0.01em]", LIVE_GREY)}>
                {hero.prefix}
                {hero.head}
                {hero.tail && <span className="text-fu-text-2">{hero.tail}</span>}
              </span>
            </Tile>
            <Tile label="24h change" grow="1.1 1 0" className="gap-1">
              {stats?.change24h == null ? <span className={VALUE}>{MISSING}</span> : <ChangeBadge value={stats.change24h} size="md" className="self-start" />}
            </Tile>
            <Tile label="24h low" grow="1 1 0" className="max-[1179px]:hidden">
              <span className={VALUE}>{statPrice(stats?.low24h, currency)}</span>
            </Tile>
            <Tile label="24h high" grow="1 1 0" className="max-[1179px]:hidden">
              <span className={VALUE}>{statPrice(stats?.high24h, currency)}</span>
            </Tile>
            <Tile label="24h volume" grow="1 1 0">
              <span className={VALUE}>{statVolume(stats?.volume24h)}</span>
            </Tile>
          </div>
        </>
      )}
      <button
        type="button"
        aria-label={panelOpen ? "Hide market activity" : "Show market activity"}
        aria-pressed={!panelOpen}
        onClick={onTogglePanel}
        className="flex h-14 w-14 flex-none items-center justify-center rounded-fu-row border-0 bg-fu-chip text-fu-text hover:bg-fu-hover"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="4" />
          <path d="M15 4v16" />
          <path d={panelOpen ? "M8 9l3 3-3 3" : "M11 9l-3 3 3 3"} />
        </svg>
      </button>
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mobile
// ---------------------------------------------------------------------------------------------------------------
export function PairHeaderMobile({ base, stats, loading }: PairHeaderProps) {
  const { view, set } = useTradeView()
  const locked = useTicketLocked()
  const label = pairLabel(stats)
  const watched = useIsWatched({ kind: "spot", address: base })
  const toggle = useToggleWatch()
  const hero = heroPrice(stats?.price, stats?.pair.quote.symbol)
  const currency = isDollarQuote(stats?.pair.quote.symbol) ? "$" : ""
  return (
    <div className="flex flex-none flex-col">
      <header className="flex h-11 flex-none items-center justify-between gap-2">
        <div role="group" aria-label="Trading mode" className="flex h-11 flex-none rounded-fu-pill bg-fu-chip">
          {(["lite", "pro"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              disabled={locked}
              onClick={() => set(v)}
              className={cn(
                "flex h-11 items-center rounded-fu-pill border-0 px-3.5 text-fu-14",
                view === v ? "bg-fu-hover font-bold text-fu-text" : "bg-transparent font-semibold text-fu-text-2"
              )}
            >
              {v === "lite" ? "Lite" : "Pro"}
            </button>
          ))}
        </div>
        {loading ? (
          <div role="status" aria-busy="true" aria-label="Loading pair" className="flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-fu-pill bg-fu-chip px-2">
            <Skeleton circle w={28} />
            <Skeleton w={110} h={12} />
          </div>
        ) : (
          // The pair title is a label: you change tokens in the order ticket (the pair select is deprecated).
          <div className="flex h-11 min-w-0 items-center gap-1.5 whitespace-nowrap rounded-fu-pill bg-fu-chip px-2 pr-3 text-fu-15 font-bold text-fu-text">
            <PairIcon base={{ symbol: iconSymbol(stats?.pair.base.symbol), src: stats?.pair.base.logoUrl }} size={28} />
            <span className="truncate">{label}</span>
          </div>
        )}
        <IconButton
          aria-label={`${watched ? "Remove" : "Add"} ${label} ${watched ? "from" : "to"} watchlist`}
          aria-pressed={watched}
          size={44}
          tone="chip"
          onClick={() => toggle.mutate({ kind: "spot", address: base })}
        >
          <IconStar size={20} filled={watched} />
        </IconButton>
      </header>
      {loading ? (
        <div role="status" aria-busy="true" aria-label="Loading pair" className="mt-2 flex h-[50px] flex-none flex-col justify-between">
          <div className="flex h-8 items-center gap-3">
            <Skeleton w={130} h={18} />
            <Skeleton w={60} h={22} />
          </div>
          <div className="flex h-4 items-center justify-between">
            <Skeleton w={96} h={10} faint />
            <Skeleton w={96} h={10} faint />
            <Skeleton w={96} h={10} faint />
          </div>
        </div>
      ) : (
        <div className="mt-2 flex h-[50px] flex-none flex-col justify-between">
          <div className="flex h-8 items-center gap-3">
            <span className={cn("text-[24px] font-extrabold leading-8 tracking-[-0.01em]", LIVE_GREY)}>
              {hero.prefix}
              {hero.head}
              {hero.tail && <span className="text-fu-text-2">{hero.tail}</span>}
            </span>
            {stats?.change24h != null && <ChangeBadge value={stats.change24h} size="lg" />}
          </div>
          {/* Grey 12px labels and bold 13px values, the same pairing as the Markets hero card. */}
          <div className="flex h-4 items-baseline justify-between text-fu-12 font-medium leading-4 text-fu-text-2 tabular-nums">
            <span>
              High <span className="text-fu-13 font-bold text-fu-text">{statPrice(stats?.high24h, currency)}</span>
            </span>
            <span>
              Low <span className="text-fu-13 font-bold text-fu-text">{statPrice(stats?.low24h, currency)}</span>
            </span>
            <span>
              24h vol <span className="text-fu-13 font-bold text-fu-text">{statVolume(stats?.volume24h)}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
