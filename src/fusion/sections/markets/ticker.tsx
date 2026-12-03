"use client"

/**
 * Footer ticker with the hover card (cross-unit export `StatusTicker`, mounted by the status bar from 1024px).
 * The ticker shows the top tokens by 24h volume, each with its 16px logo, and repeats the list until the bar is full. The pointer over a token, or keyboard focus on it, opens a card above the ticker with
 * the price, the 24h change, the numbers of the token and "Trade <SYM>". Board: N-Markets-TickerCard.
 * Prices turn grey while the connection is not live (`live` false). Grey is not red or green.
 */
import Link from "next/link"
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"

import { useConnection, useTicker, type MarketToken } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { formatAmount, formatCompact, formatPrice, MISSING } from "@/fusion/lib/format"
import { ChangeBadge, ChangeText, Popover, PopoverAnchor, PopoverContent, PriceText, TokenIcon } from "@/fusion/ui"

import { swapsText, tradeHref } from "./helpers"

const CLOSE_DELAY_MS = 150
/** Tokens in one loop of the scrolling row. */
const TICKER_MAX = 15
export const TICKER_DENYLIST = ["moncock"]

function acceptsTickerToken(token: MarketToken): boolean {
  return !!token.logoUrl && token.price !== null &&
    !/test/i.test(token.symbol) && !/test/i.test(token.name) &&
    !TICKER_DENYLIST.includes(token.symbol.toLowerCase())
}
/** Scroll speed: the loop takes this many seconds per token. */
const SECONDS_PER_TOKEN = 3.5
/** Skeleton pills while the first read runs. */
const TICKER_SKELETONS = 6

function CardRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex h-7 items-center justify-between text-fu-13">
      <span className="text-fu-text-2">{label}</span>
      <span className={cn("font-semibold", value === MISSING ? "text-fu-text-2" : "text-fu-text")}>{value}</span>
    </div>
  )
}

function count(n: number | null): string {
  return n === null ? MISSING : formatAmount(n, { maxDecimals: 0 })
}

/** The card of one token. */
function TickerCard({ token }: { token: MarketToken }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <TokenIcon src={token.logoUrl} symbol={token.symbol} size={32} monogramTone="strong" />
        <div className="flex min-w-0 flex-col">
          <span className="text-fu-15 font-bold leading-5">{token.symbol}</span>
          <span className="truncate text-fu-13 leading-4 text-fu-text-2">{token.name}</span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-fu-20 font-bold">{formatPrice(token.price, { decimals: 6 }).text}</span>
        <ChangeBadge value={token.change24h} />
      </div>
      <div className="flex flex-col">
        <CardRow label="24h volume" value={formatCompact(token.volume24h)} />
        <CardRow label="Liquidity" value={formatCompact(token.liquidity)} />
        <CardRow label="Market cap" value={formatCompact(token.marketCap)} />
        <CardRow label="Swaps" value={swapsText(token.swaps24h)} />
        <CardRow label="Makers" value={count(token.makers24h)} />
      </div>
      <Link
        href={tradeHref(token)}
        className="flex h-10 items-center justify-center rounded-fu-pill bg-fu-amber text-fu-14 font-bold text-fu-ink hover:bg-fu-amber-hover"
      >
        Trade {token.symbol}
      </Link>
    </div>
  )
}

/**
 * `live` greys the prices while the connection is not live. When the caller gives no value, the component reads the connection itself.
 */
export function StatusTicker({ live }: { live?: boolean } = {}) {
  const tickerQuery = useTicker({ limit: TICKER_MAX, accepts: acceptsTickerToken })
  const tokens = tickerQuery.data
  const connection = useConnection().data
  const isLive = live ?? connection?.status === "live"
  const [openAddress, setOpenAddress] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])
  const show = useCallback(
    (address: string) => {
      cancel()
      setOpenAddress(address)
    },
    [cancel]
  )
  const hide = useCallback(() => {
    cancel()
    timer.current = setTimeout(() => setOpenAddress(null), CLOSE_DELAY_MS)
  }, [cancel])
  useEffect(() => cancel, [cancel])

  // One copy of the row repeats the token list until it is at least as wide as the bar, so a short list still fills the bar on
  // every frame. Each repeat has the same width, so the width of one list is the copy width divided by `reps`.
  const boxRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const [reps, setReps] = useState(1)
  useLayoutEffect(() => {
    const box = boxRef.current
    const row = rowRef.current
    if (!box || !row) return
    const measure = () =>
      setReps((r) => {
        const one = row.offsetWidth / r
        return one > 0 ? Math.max(1, Math.ceil(box.clientWidth / one)) : r
      })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [tokens])

  // While the first attempt runs the row shows skeleton pills (board N-Markets-Loading). Once an attempt has failed (the query is
  // retrying), a failed read or an empty list, the row shows nothing, so it never pulses next to a finished error panel.
  if (tickerQuery.isPending) {
    if (tickerQuery.failureCount > 0) return null
    return (
      <div aria-hidden="true" className="flex h-8 min-w-0 items-center gap-6 overflow-hidden whitespace-nowrap">
        {Array.from({ length: TICKER_SKELETONS }, (_, i) => (
          <span key={i} className="fu-pulse flex items-center gap-1.5">
            <span className="block h-2.5 w-10 rounded-fu-pill bg-fu-chip" />
            <span className="block h-2.5 w-14 rounded-fu-pill bg-fu-chip" />
          </span>
        ))}
      </div>
    )
  }
  if (!tokens || tokens.length === 0) return null
  // The row renders twice and the track moves left by one copy, so the loop has no seam. Only the first list of the first copy
  // is in the tab order and read by screen readers. A card is keyed by copy, repeat and address, so only the hovered token opens it.
  const items = (copy: 0 | 1) =>
    Array.from({ length: reps }, (_, rep) => rep).flatMap((rep) => tokens.map((t) => {
      const key = `${copy}:${rep}:${t.address}`
      const extra = copy === 1 || rep > 0
      const open = openAddress === key
      return (
        <Popover key={key} open={open} onOpenChange={(next) => (next ? show(key) : setOpenAddress(null))} modal={false}>
          <PopoverAnchor asChild>
            <Link
              href={tradeHref(t)}
              tabIndex={extra ? -1 : undefined}
              aria-hidden={extra || undefined}
              onMouseEnter={() => show(key)}
              onMouseLeave={hide}
              onFocus={() => show(key)}
              onBlur={hide}
              aria-label={`${t.symbol} ${formatPrice(t.price, { keepZeros: true }).text}, show details`}
              className={cn(
                "flex h-4 flex-none items-center gap-1.5 rounded-fu-xs text-fu-text-2 no-underline",
                open && "bg-fu-hover shadow-[0_0_0_4px_var(--hover)]"
              )}
            >
              <TokenIcon src={t.logoUrl} symbol={t.symbol} size={16} />
              <span className="font-semibold text-fu-text">{t.symbol}</span>
              <PriceText value={t.price} keepZeros className={isLive ? undefined : "text-fu-text-2"} />
              <ChangeText value={t.change24h} className={isLive ? undefined : "text-fu-text-2"} />
            </Link>
          </PopoverAnchor>
          <PopoverContent
            side="top"
            align="start"
            alignOffset={-16}
            sideOffset={16}
            width={280}
            padding={16}
            elevation="pop"
            className="bg-fu-panel shadow-fu-dialog"
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onMouseEnter={cancel}
            onMouseLeave={hide}
            onFocus={cancel}
            role="tooltip"
            aria-label={`${t.symbol} details`}
          >
            <TickerCard token={t} />
          </PopoverContent>
        </Popover>
      )
    }))
  // The track stops while a card is open, so the card stays on its token, and while prices are paused.
  return (
    <div ref={boxRef} className="fu-marquee-mask flex h-8 min-w-0 flex-1 items-center overflow-hidden whitespace-nowrap" aria-label="Top tokens by volume">
      <div
        className="fu-marquee flex w-max flex-none items-center"
        data-paused={openAddress !== null || !isLive}
        style={{ "--fu-marquee-duration": `${tokens.length * reps * SECONDS_PER_TOKEN}s` } as CSSProperties}
      >
        <div ref={rowRef} className="flex flex-none items-center gap-x-6 pr-6">{items(0)}</div>
        <div className="flex flex-none items-center gap-x-6 pr-6" aria-hidden="true">
          {items(1)}
        </div>
      </div>
    </div>
  )
}
