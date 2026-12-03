"use client"

/**
 * Inline states of the Markets list: the stale banner, the error panel, the empty panels and the skeleton rows.
 * Each one has a desktop and a mobile layout (`layout`). Sizes and copy come from N-Markets-Error, -Loading, -Filter and -Watchlist.
 * Also the watchlist star of the rows and of the search overlay. It lives here so the lazy search overlay stays out of the page chunk.
 */
import type { ReactNode } from "react"

import { useIsWatched, useToggleWatch, type MarketToken } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { Button, IconInfo, IconSearch, IconStar, IconWifiOff, Skeleton, Spinner } from "@/fusion/ui"

export type Layout = "desktop" | "mobile"

// ---------------------------------------------------------------------------------------------------------------
// Banner and error panel
// ---------------------------------------------------------------------------------------------------------------
/** "Couldn't refresh. Prices from 2m ago." with "Retry". The rows below stay. */
export function StaleBanner({ layout, ageText, retrying, onRetry }: { layout: Layout; ageText: string; retrying: boolean; onRetry: () => void }) {
  const desktop = layout === "desktop"
  return (
    <div
      role="status"
      className={cn(
        "flex flex-none items-center justify-between gap-3 bg-fu-panel text-fu-13 text-fu-text",
        desktop ? "mb-1 h-10 rounded-fu-row pl-4 pr-1" : "mt-2 min-h-11 gap-2 rounded-fu-block pl-3 pr-1 leading-[18px]"
      )}
    >
      <span className="flex items-center gap-2">
        <IconInfo size={16} className="flex-none" />
        Couldn&apos;t refresh. Prices from {ageText}.
      </span>
      {retrying ? (
        desktop ? (
          <span aria-busy="true" className="flex h-8 items-center gap-2 px-3 font-semibold text-fu-text-2">
            <Spinner size={16} />
            Retrying
          </span>
        ) : (
          <span aria-busy="true" aria-label="Retrying" className="flex h-9 w-11 flex-none items-center justify-center">
            <Spinner size={16} />
          </span>
        )
      ) : (
        <button
          type="button"
          onClick={onRetry}
          className={cn(
            "flex-none rounded-fu-pill border-0 bg-fu-chip font-semibold text-fu-text hover:bg-fu-hover",
            desktop ? "h-8 px-3 text-fu-13" : "h-9 px-3 text-fu-14"
          )}
        >
          Retry
        </button>
      )}
    </div>
  )
}

/** The list cannot load and nothing is cached. "Try again" is the one amber button when the top bar has none. */
export function ErrorPanel({ layout, retrying, onRetry, primary }: { layout: Layout; retrying: boolean; onRetry: () => void; primary: boolean }) {
  const desktop = layout === "desktop"
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-2 text-center", desktop ? "m-auto" : "flex-none px-4 pt-24")}>
      <span className={cn("flex items-center justify-center rounded-fu-round bg-fu-chip text-fu-text-2", desktop ? "h-12 w-12" : "h-14 w-14")}>
        <IconWifiOff size={desktop ? 22 : 24} />
      </span>
      <h2 className={cn("m-0 mt-2 font-bold text-fu-text", desktop ? "text-fu-18" : "text-fu-20")}>Couldn&apos;t load markets</h2>
      <p className={cn("m-0 text-fu-text-2", desktop ? "text-fu-14" : "text-fu-15")}>Check your connection and try again.</p>
      <Button
        variant={primary ? "primary" : "secondary"}
        size={desktop ? "md" : "xl"}
        className={cn("mt-2", desktop ? "px-6" : "px-7 font-extrabold")}
        loading={retrying}
        onClick={onRetry}
      >
        {retrying ? "Trying again" : "Try again"}
      </Button>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Empty panels
// ---------------------------------------------------------------------------------------------------------------
function EmptyBlock({ layout, icon, title, description, action }: { layout: Layout; icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  const desktop = layout === "desktop"
  return (
    <div role="status" className={cn("flex flex-col items-center gap-2 text-center", desktop ? "m-auto" : "flex-none px-4 pt-24")}>
      <span className={cn("flex items-center justify-center rounded-fu-round bg-fu-chip text-fu-text-2", desktop ? "h-12 w-12" : "h-14 w-14")}>{icon}</span>
      <h2 className={cn("m-0 mt-2 font-bold text-fu-text", desktop ? "text-fu-18" : "text-fu-20")}>{title}</h2>
      <p className={cn("m-0 text-fu-text-2", desktop ? "text-fu-14" : "text-fu-15")}>{description}</p>
      {action}
    </div>
  )
}

/** "Your watchlist is empty" with "Search tokens". */
export function WatchlistEmpty({ layout, onSearch }: { layout: Layout; onSearch: () => void }) {
  const desktop = layout === "desktop"
  return (
    <EmptyBlock
      layout={layout}
      icon={<IconStar size={desktop ? 22 : 24} />}
      title="Your watchlist is empty"
      description="Star tokens in search or on a Trade pair to keep them here."
      action={
        <button
          type="button"
          onClick={onSearch}
          className={cn(
            "mt-2 flex items-center gap-2 rounded-fu-pill border-0 bg-fu-chip font-semibold text-fu-text hover:bg-fu-hover",
            desktop ? "h-10 pl-3 pr-4 text-fu-14" : "h-11 pl-4 pr-5 text-fu-15"
          )}
        >
          <IconSearch size={18} />
          Search tokens
        </button>
      }
    />
  )
}

/**
 * An empty tab (Trending or New) or an empty list with no filter. These tabs have no source that returns rows today, and the app never
 * shows invented rows. The copy is not on a board: see the open items of docs/frontend/10-markets.md.
 */
export function GroupEmpty({ layout, tab }: { layout: Layout; tab: "trending" | "new" | "all" }) {
  const title = tab === "trending" ? "Nothing is trending now" : tab === "new" ? "No new tokens now" : "No tokens to show"
  const description = tab === "all" ? "The token list is empty. Try again later." : "Tokens show here when the market has data for this group."
  return <EmptyBlock layout={layout} icon={<IconInfo size={layout === "desktop" ? 22 : 24} />} title={title} description={description} />
}

/** "No tokens match “zzz”" with "Clear filter", or "No tokens match these filters" with "Clear all". */
export function NoMatch({ layout, text, actionLabel, onAction }: { layout: Layout; text: string; actionLabel: string; onAction: () => void }) {
  const desktop = layout === "desktop"
  return (
    <div
      role="status"
      className={cn(
        "flex flex-none flex-col items-center text-fu-text-2",
        desktop ? "h-60 justify-center gap-4 text-fu-14" : "gap-4 pt-12 text-fu-15 leading-5"
      )}
    >
      <span>{text}</span>
      <button
        type="button"
        onClick={onAction}
        className={cn(
          "rounded-fu-pill border-0 bg-fu-chip font-semibold text-fu-text hover:bg-fu-hover",
          desktop ? "h-9 px-4 text-fu-14" : "h-11 px-5 text-fu-15"
        )}
      >
        {actionLabel}
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Watchlist star
// ---------------------------------------------------------------------------------------------------------------
export function starLabel(symbol: string, on: boolean): string {
  return on ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`
}

export function Star({ on, label, onClick, size }: { on: boolean; label: string; onClick: () => void; size: Layout }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClick()
      }}
      className={cn(
        "flex flex-none items-center justify-center rounded-fu-round border-0 bg-transparent hover:bg-fu-hover",
        size === "desktop" ? "h-8 w-8" : "h-11 w-11",
        on ? "text-fu-text" : "text-fu-text-2"
      )}
    >
      <IconStar size={size === "desktop" ? 18 : 20} filled={on} />
    </button>
  )
}

/** The star of a token row on Markets. */
export function TokenStar({ token, size }: { token: MarketToken; size: Layout }) {
  const item = { kind: "spot", address: token.address } as const
  const on = useIsWatched(item)
  const toggle = useToggleWatch()
  return <Star on={on} label={starLabel(token.symbol, on)} onClick={() => toggle.mutate(item)} size={size} />
}

// ---------------------------------------------------------------------------------------------------------------
// Skeleton rows
// ---------------------------------------------------------------------------------------------------------------
/** A skeleton row of the table. It uses the column template of the table (`--fu-cols`). `cells` is the number of columns between the token and the end. */
export function SkeletonTableRow({ widths, spark, buy }: { widths: number[]; spark: boolean; buy: boolean }) {
  return (
    <div aria-hidden="true" className="fu-pulse grid h-14 grid-cols-[var(--fu-cols)] items-center gap-x-4 px-4">
      <div className="flex items-center gap-3">
        {/* The star of the row: 32px and its 8px gap. */}
        <span className="w-7 flex-none" />
        <Skeleton circle w={32} faint />
        <div className="flex flex-col gap-1.5">
          <Skeleton w={64} h={12} faint />
          <Skeleton w={96} h={10} faint />
        </div>
      </div>
      {widths.map((w, i) => (
        <div key={i} className="flex justify-end">
          <Skeleton w={w} h={12} faint />
        </div>
      ))}
      {spark && (
        <div className="flex justify-end">
          <Skeleton w={104} h={24} faint />
        </div>
      )}
      {buy && <div />}
    </div>
  )
}

export function MobileSkeletonRow() {
  return (
    <div aria-hidden="true" className="fu-pulse flex h-16 flex-none items-center gap-3">
      <Skeleton circle w={40} faint />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton w={72} h={12} faint />
        <Skeleton w={96} h={10} faint />
      </div>
      <div className="flex flex-none flex-col items-end gap-2">
        <Skeleton w={64} h={12} faint />
        <Skeleton w={48} h={10} faint />
      </div>
      <span className="h-11 w-11 flex-none rounded-fu-round bg-fu-chip" />
    </div>
  )
}

/** The status line of a list: a spinner and a text ("Loading more tokens…"). */
export function LoadingLine({ text, height = 48 }: { text: string; height?: 40 | 48 }) {
  return (
    <div role="status" className={cn("flex flex-none items-center justify-center gap-3 text-fu-13 text-fu-text-2", height === 48 ? "h-12" : "h-10")}>
      <Spinner size={16} />
      {text}
    </div>
  )
}
