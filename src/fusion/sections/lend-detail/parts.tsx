"use client"

/**
 * Small pieces of the Lend detail page that desktop and mobile share. Sizes come from the boards
 * (L2-Lend-Detail, L2-Lend-Detail-Mobile, L2-Lend-Sheet-Mobile).
 */
import { useRouter } from "next/navigation"
import { useId, useLayoutEffect, useRef, type ReactNode } from "react"

import { useInterestModel, type LendMarket } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { formatCompact, formatFixed, sanitizeAmountInput } from "@/fusion/lib/format"
import { hfTier, liquidationDropText } from "@/fusion/lib/hf"
import { Button, Checkbox, IconWallet, Spinner, StatusLine, TokenIcon } from "@/fusion/ui"

import { useDetail } from "./controller"
import type { Banner, EngineView, HealthView } from "./engine"
import { formatHf } from "@/fusion/lib/hf"

/** Two letters of the boards' monogram circles: WM, UC, UT, WE, WB, DA. */
const LETTERS: Record<string, string> = { tWMON2: "WM", tUSDC2: "UC", tUSDT: "UT", tWETH: "WE", tWBTC: "WB", tDAI: "DA" }
export function lettersOf(symbol: string): string {
  return LETTERS[symbol] ?? symbol.replace(/^t/, "").slice(0, 2).toUpperCase()
}

export function MarketLogo({ market, size }: { market: Pick<LendMarket, "symbol" | "logoUrl">; size: number }) {
  return <TokenIcon src={market.logoUrl} symbol={lettersOf(market.symbol)} size={size} />
}

export const pct = (value: number, dp = 2) => `${formatFixed(value, dp)}%`

/** "Total supplied $1.00M · Max LTV 75% · Liquidation 80%". */
export function reserveLine(m: LendMarket): string {
  return `Total supplied ${formatCompact(m.totalSupplied, { precise: true })} · Max LTV ${Math.round(m.ltv)}% · Liquidation ${Math.round(m.liquidationThreshold)}%`
}

/** Optimal utilization of a market: the interest model value, 80 until the model loads (or when it is missing). */
export function useOptimalUtilization(symbol: string): number {
  const q = useInterestModel(symbol)
  return q.data?.optimalUtilization ?? 80
}

/** Utilization bar with the tick at the optimal utilization. */
export function UtilizationBar({ utilization, optimal = 80, className, label }: { utilization: number; optimal?: number; className?: string; label: string }) {
  return (
    <div role="img" aria-label={label} className={cn("relative h-1.5 rounded-fu-pill bg-fu-chip", className)}>
      <div className="h-1.5 rounded-fu-pill bg-fu-bar-1" style={{ width: `${Math.min(100, Math.max(0, utilization))}%` }} />
      <div className="absolute -top-[3px] h-3 w-0.5 -translate-x-px rounded-[1px] bg-fu-text" style={{ left: `${optimal}%` }} />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Form pieces
// ---------------------------------------------------------------------------------------------------------------
export function PrimaryButton({ view, label, onClick, mobile }: { view: EngineView; label?: string; onClick: () => void; mobile?: boolean }) {
  return (
    <Button
      variant="primary"
      size={mobile ? "2xl" : "xl"}
      fullWidth
      disabled={!view.ok}
      loading={view.busy}
      onClick={onClick}
      className={cn("flex-none", mobile && "text-fu-17")}
    >
      {label ?? view.label}
    </Button>
  )
}

/** "1200.5" shows as "1,200.5". The raw decimal string stays in state. A trailing dot is kept while typing. */
export function groupAmount(raw: string): string {
  const dot = raw.indexOf(".")
  const whole = dot >= 0 ? raw.slice(0, dot) : raw
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dot >= 0 ? raw.slice(dot) : "")
}

/** Amount well of the action form. Desktop: label row 24, input row 40, footer row 20. Mobile: 28, 56, 20. */
export function AmountWell({ mobile, loggedOut }: { mobile?: boolean; loggedOut?: boolean }) {
  const d = useDetail()
  const { view, market } = d
  const id = useId()
  const dim = !loggedOut && (mobile ? view.lockedMobile : view.locked)
  const readOnly = view.busy
  const inputRef = useRef<HTMLInputElement>(null)
  // Characters (not commas) left of the caret after an edit, so the caret stays put when the separators move.
  const caret = useRef<number | null>(null)
  const shown = groupAmount(d.amount)
  useLayoutEffect(() => {
    const el = inputRef.current
    const keep = caret.current
    caret.current = null
    if (!el || keep === null || document.activeElement !== el) return
    let seen = 0
    let pos = 0
    while (pos < shown.length && seen < keep) {
      if (shown[pos] !== ",") seen++
      pos++
    }
    el.setSelectionRange(pos, pos)
  }, [shown])
  return (
    <div
      aria-disabled={dim || undefined}
      className={cn(
        "fu-well flex flex-none flex-col rounded-fu-block bg-fu-chip",
        mobile ? "px-4 py-3" : "px-4 pb-3 pt-2",
        dim && (mobile ? "pointer-events-none opacity-40" : "pointer-events-none opacity-50"),
      )}
    >
      <div className={cn("flex items-center justify-between text-fu-text-2", mobile ? "h-7 text-fu-14" : "h-6 text-fu-13")}>
        <label htmlFor={id}>{view.wellLabel}</label>
        {loggedOut ? null : mobile ? (
          <span>{`${view.balanceLabel} ${view.balanceText}`}</span>
        ) : (
          <span className="mr-1 flex items-center gap-1">
            <IconWallet size={14} />
            {`${view.balanceLabel} ${view.balanceText}`}
          </span>
        )}
      </div>
      <div className={cn("flex items-center gap-2", mobile ? "h-14" : "h-10")}>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          data-no-ring=""
          placeholder="0"
          ref={inputRef}
          value={shown}
          readOnly={readOnly}
          disabled={dim}
          onChange={(e) => {
            if (readOnly) return
            const el = e.target
            const before = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/,/g, "")
            caret.current = before.length
            d.setAmount(sanitizeAmountInput(el.value.replace(/,/g, ""), market.decimals))
          }}
          className={cn(
            "min-w-0 flex-1 border-0 bg-transparent p-0 font-bold tabular-nums text-fu-text outline-none placeholder:text-fu-text-2",
            mobile ? "h-14 text-fu-36" : "h-10 text-fu-24",
          )}
        />
        <span
          className={cn(
            "flex flex-none items-center gap-2 rounded-fu-pill bg-fu-hover font-bold",
            mobile ? "h-11 pl-2 pr-3 text-fu-16" : "h-9 pl-1.5 pr-3 text-fu-14",
          )}
        >
          <MarketLogo market={market} size={mobile ? 28 : 24} />
          {market.symbol}
        </span>
      </div>
      <div className={cn("flex h-5 items-center justify-between text-fu-text-2", mobile ? "text-fu-14" : "text-fu-13")}>
        <span>{view.usdText}</span>
        {!mobile && <span>{view.variableText}</span>}
      </div>
    </div>
  )
}

export function AmountChips({ mobile }: { mobile?: boolean }) {
  const d = useDetail()
  const { view } = d
  const dim = mobile ? view.lockedMobile : view.locked
  // The accessible name is the visible text (WCAG 2.5.3 Label in Name), so there is no aria-label.
  const items: Array<{ key: 25 | 50 | 75 | "max"; label: string }> = [
    { key: 25, label: "25%" },
    { key: 50, label: "50%" },
    { key: 75, label: "75%" },
    { key: "max", label: "Max" },
  ]
  return (
    <div role="group" aria-label="Amount shortcuts" className={cn("flex flex-none gap-2", dim && (mobile ? "pointer-events-none opacity-40" : "pointer-events-none opacity-50"))}>
      {items.map((c) => {
        const on = d.activeChip === c.key
        return (
          <button
            key={c.key}
            type="button"
            aria-pressed={on}
            disabled={view.busy || dim}
            onClick={() => (c.key === "max" ? d.max() : d.chip(c.key))}
            className={cn(
              "flex-1 rounded-fu-pill border-0 p-0 font-semibold hover:bg-fu-hover",
              mobile ? "h-11 text-fu-15" : "h-8 text-fu-14",
              on ? "bg-fu-hover text-fu-text" : "bg-fu-chip text-fu-text-2",
            )}
          >
            {c.label}
          </button>
        )
      })}
    </div>
  )
}

/** "I understand this position could be liquidated": the button stays off until it is ticked (`view.needsAck`). */
export function RiskAck({ mobile }: { mobile?: boolean }) {
  const d = useDetail()
  if (!d.view.needsAck) return null
  return (
    <Checkbox
      label="I understand this position could be liquidated"
      checked={d.acknowledged}
      disabled={d.view.busy}
      onCheckedChange={(on) => d.setAcknowledged(on === true)}
      className={cn("flex-none", mobile ? "min-h-11 text-fu-15" : "min-h-8")}
    />
  )
}

/** The one status slot under the chips. `mobile` swaps the success link to "Monadscan" and the sizes. */
export function StatusBanner({ banner, mobile, href }: { banner: Banner; mobile?: boolean; href?: string | null }) {
  const router = useRouter()
  if (banner.kind === "none") return null
  const kind = banner.kind === "spin" ? "progress" : banner.kind === "ok" ? "success" : banner.kind === "warn" ? "warning" : "info"
  let link: { label: string; href?: string; onClick?: () => void; external?: boolean } | undefined
  if (banner.link === "monadscan") link = { label: mobile ? "Monadscan" : "View on Monadscan", href: href ?? undefined, external: true }
  else if (banner.link === "faucet") link = { label: "Get test tokens", onClick: () => router.push("/faucet") }
  return (
    <StatusLine kind={kind} link={link} className={cn("bg-transparent", mobile && "min-h-10 py-2 text-fu-14 leading-5")}>
      {banner.text}
    </StatusLine>
  )
}

function Arrow() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

/** Mobile sheet row: "Health factor    2.00 -> 1.60", and the drop to liquidation under it when there is debt. */
export function HealthRow({ health }: { health: HealthView }) {
  const from = hfTier(health.now)
  const to = hfTier(health.next)
  const drop = liquidationDropText(health.next !== undefined ? health.next : health.now)
  return (
    <>
      <div className="flex h-8 items-center justify-between text-fu-14">
        <span className="text-fu-text-2">Health factor</span>
        <span className="flex items-center gap-1.5 font-semibold">
          <span style={{ color: from.color }}>{formatHf(health.now)}</span>
          {health.next !== undefined && (
            <>
              <Arrow />
              <span style={{ color: to.color }}>{formatHf(health.next)}</span>
            </>
          )}
        </span>
      </div>
      {drop && <p className="m-0 text-fu-13 leading-[18px] text-fu-text-2">{drop}</p>}
    </>
  )
}

export function SheetRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex h-8 items-center justify-between text-fu-14">
      <span className="text-fu-text-2">{label}</span>
      <span className="font-semibold">{children}</span>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Collateral switch
// ---------------------------------------------------------------------------------------------------------------
/** "Use as collateral": on, off, busy (spinner in the knob) and locked (dimmed while collateral backs a borrow). */
export function CollateralSwitch({ mobile, labelledBy }: { mobile?: boolean; labelledBy?: string }) {
  const { collateral } = useDetail()
  const inactive = collateral.locked || collateral.busy
  return (
    <button
      type="button"
      role="switch"
      aria-checked={collateral.on}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : "Use as collateral"}
      aria-disabled={collateral.locked || undefined}
      aria-busy={collateral.busy || undefined}
      onClick={() => !inactive && collateral.toggle()}
      className={cn(
        "flex flex-none items-center rounded-fu-pill border-0 p-0.5",
        mobile ? "h-8 w-[52px]" : "h-7 w-11",
        collateral.on ? "justify-end bg-fu-bar-1" : "justify-start bg-fu-chip",
        collateral.locked ? "cursor-not-allowed opacity-40" : "cursor-pointer",
      )}
    >
      <span className={cn("flex items-center justify-center rounded-fu-round", mobile ? "h-7 w-7" : "h-6 w-6", collateral.on ? "bg-fu-ink" : "bg-fu-text-2")}>
        {collateral.busy && <Spinner size={mobile ? 16 : 14} ring="color-mix(in srgb, var(--text-2) 40%, transparent)" tone={collateral.on ? "light" : "ink"} />}
      </span>
    </button>
  )
}
