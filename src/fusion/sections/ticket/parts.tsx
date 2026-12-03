"use client"

/**
 * Pieces that the Pro ticket and the Lite card share. Each piece takes the model of `useTicket` and draws one block.
 * Sizes and colours come from the boards (T-Buy-1-Ready, F-Swap-Mobile, TM-Limit, N-Order-States-*). The layout is a prop,
 * not a breakpoint, so a mobile card can sit on a wide dev page.
 */
import * as React from "react"

import { cn } from "@/fusion/lib/cn"
import { formatAmount, splitDim } from "@/fusion/lib/format"
import { openDeposit } from "@/fusion/state/overlays"
import {
  AmountField,
  type AmountFieldProps,
  Button,
  IconButton,
  IconCheck,
  IconChevronDown,
  IconDepth,
  IconFlip,
  IconGear,
  IconInfo,
  IconLock,
  IconRefreshSmall,
  IconSliders,
  IconWarning,
  LinkButton,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ProgressBlock,
  Skeleton,
  SkeletonGroup,
  Spinner,
  TokenChip,
  TokenIcon,
  type ProgressStep,
} from "@/fusion/ui"
import { NATIVE_ADDRESS } from "@/fusion/lib/constants"

import { useTicketBridge } from "./bridge"
import type { StepRow, TicketModel, TokenView } from "./useTicket"
import { SlippageEditor } from "../global/slippage"

// Rows --------------------------------------------------------------------------------------------------------------

/** A label and value row. Desktop h20 and 13px, mobile h28 and 14px. */
export function Row({ label, children, mobile, className }: { label: React.ReactNode; children?: React.ReactNode; mobile?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3", mobile ? "h-7 text-fu-14" : "h-5 text-fu-13", className)}>
      <dt className="m-0 font-normal text-fu-text-2">{label}</dt>
      <dd className="m-0 text-right font-semibold text-fu-text">{children}</dd>
    </div>
  )
}

/** The hint line that replaces a row: "You need 187.60 USDC more", "You have 0.00 MON" with "Deposit MON". */
export function HintLine({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("flex h-5 items-center justify-between gap-3 text-fu-13", className)}>
      <span className="flex min-w-0 items-center gap-1.5 font-semibold text-fu-text">
        <IconInfo size={14} className="flex-none text-fu-text-2" />
        <span className="truncate">{children}</span>
      </span>
      {action}
    </div>
  )
}

export function DepositLink({ className }: { className?: string }) {
  return (
    <LinkButton type="button" tone="muted" className={cn("flex-none text-fu-13", className)} onClick={() => openDeposit({ token: NATIVE_ADDRESS as `0x${string}` })}>
      Deposit MON
    </LinkButton>
  )
}

/**
 * The price impact row. `warn` is the grey card with "Above 1%". `block` has the "Adjust" link. An estimate reads "Vs market price"
 * and `gap` is its card above the max, with the note under the line.
 */
export function ImpactRow({ m, mobile }: { m: TicketModel; mobile?: boolean }) {
  if (!m.impactText) return null
  const mode = m.state.impact
  if (mode === "none") return <Row label={m.impactLabel} mobile={mobile}>{m.impactText}</Row>
  const head = (
    <span className="flex min-w-0 items-center gap-1.5 font-bold text-fu-text">
      <IconWarning size={14} className="flex-none" />
      <span className="truncate">{m.impactLabel} {m.impactText}</span>
    </span>
  )
  if (mode === "gap") {
    return (
      <div className={cn("-mx-2 flex flex-col rounded-fu-sm px-2 py-1", mobile ? "text-fu-14" : "text-fu-13")}>
        <span className={cn("flex items-center", mobile ? "h-7" : "h-5")}>{head}</span>
        <p className="m-0 leading-5 text-fu-text-2">{m.impactNote}</p>
      </div>
    )
  }
  return (
    <div className={cn("-mx-2 flex items-center justify-between gap-3 rounded-fu-sm px-2", mobile ? "h-7 text-fu-14" : "h-5 text-fu-13")}>
      {head}
      {mode === "block" ? (
        <LinkButton type="button" tone="muted" className={mobile ? "text-fu-13" : "text-fu-13"} onClick={() => m.openSlippage("adjust")}>
          Adjust
        </LinkButton>
      ) : (
        <span className="flex-none text-fu-text-2">Above 1%</span>
      )}
    </div>
  )
}

/** The quote age line on desktop with the refresh button. */
export function QuoteLine({ m }: { m: TicketModel }) {
  return (
    <div className="flex h-5 items-center justify-between text-fu-13 text-fu-text-2">
      <span>{m.quoteAgeText}</span>
      <button
        type="button"
        aria-label="Refresh quote"
        onClick={m.refreshQuote}
        disabled={m.locked}
        className="flex h-5 w-5 items-center justify-center rounded-fu-pill border-0 bg-transparent text-fu-text-2 hover:bg-fu-hover disabled:cursor-default"
      >
        <IconRefreshSmall size={12} className={m.quoteRefreshing ? "fu-spin" : undefined} />
      </button>
    </div>
  )
}

// Route -------------------------------------------------------------------------------------------------------------

export function RouteBar({ m, mobile }: { m: TicketModel; mobile?: boolean }) {
  const a = mobile ? "bg-fu-text" : "bg-fu-bar-1"
  const b = mobile ? "bg-fu-bar-2" : "bg-[#4B4D5C]"
  const colours = [
    { fill: a, dot: a },
    { fill: b, dot: b },
  ]
  if (m.splits.length === 0) return null
  return (
    <>
      <div className="flex h-2 gap-0.5" role="img" aria-label={`Route split: ${m.splits.map((s) => `${s.label} ${s.percent ?? ""}%`).join(", ")}`}>
        {m.splits.map((s, i) => (
          <div key={s.label} className={cn("rounded-fu-pill", colours[i % 2].fill)} style={{ flex: s.percent ?? 1 }} />
        ))}
      </div>
      <div className="flex h-4 items-center justify-between text-fu-13 leading-4 text-fu-text-2">
        {m.splits.map((s, i) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-fu-round", colours[i % 2].dot)} />
            {s.percent === null ? s.label : `${s.label} ${s.percent}%`}
          </span>
        ))}
      </div>
    </>
  )
}

/** Desktop route block: "Route  USDC → WMON", the split bar and the legend. Hidden when the quote has no route. */
export function RouteBlock({ m }: { m: TicketModel }) {
  if (!m.routePath) return null
  return (
    <div className="flex h-14 flex-none flex-col justify-between">
      <div className="flex h-4 items-center justify-between text-fu-13">
        <span className="text-fu-text-2">Route</span>
        <span className="text-fu-text-2">{m.routePath}</span>
      </div>
      {m.splits.length > 0 ? <RouteBar m={m} /> : null}
    </div>
  )
}

// Skeletons ----------------------------------------------------------------------------------------------------------

const SK_ROWS: Array<[number, number]> = [
  [40, 136],
  [80, 56],
  [96, 112],
  [80, 88],
  [120, 20],
]

export function DetailsSkeleton({ mobile, withRoute = true, rows = 5 }: { mobile?: boolean; withRoute?: boolean; rows?: number }) {
  return (
    <SkeletonGroup label="Loading quote" className="flex flex-none flex-col gap-3">
      <div className="flex flex-col">
        {SK_ROWS.slice(0, rows).map(([l, r], i) => (
          <div key={i} className={cn("flex items-center justify-between", mobile ? "h-7" : "h-5")}>
            <Skeleton w={l} />
            <Skeleton w={r} />
          </div>
        ))}
      </div>
      {withRoute ? (
        <div className="flex h-14 flex-col justify-between">
          <div className="flex h-4 items-center justify-between">
            <Skeleton w={40} />
            <Skeleton w={96} />
          </div>
          <Skeleton w="100%" h={8} />
          <div className="flex h-4 items-center justify-between">
            <Skeleton w={104} />
            <Skeleton w={120} />
          </div>
        </div>
      ) : null}
    </SkeletonGroup>
  )
}

// Details (desktop) ---------------------------------------------------------------------------------------------------

/** The rows under the wells on desktop (Pro and Lite). The mode comes from `deriveTicketState()`. */
export function DesktopDetails({ m }: { m: TicketModel }) {
  const s = m.state
  switch (s.details) {
    case "none":
      return s.hint ? <p className="m-0 flex-none text-fu-13 leading-[18px] text-fu-text-2">{s.hint}</p> : null
    case "skeleton":
      return <DetailsSkeleton />
    case "wrap":
      return (
        <dl className="m-0 flex flex-none flex-col">
          <Row label="Type">{m.pairKind === "wrap" ? "Wrap, 1:1" : "Unwrap, 1:1"}</Row>
          <Row label="Network fee">{m.feeText}</Row>
        </dl>
      )
    case "fee":
      return (
        <div className="flex flex-none flex-col">
          <dl className="m-0 flex flex-col">
            {m.rateRow ? <Row label="Rate">{m.rateRow}</Row> : null}
            <Row label="Network fee">{m.feeText}</Row>
          </dl>
          <HintLine action={<DepositLink />}>You have {s.monHave ?? "0.00"} MON</HintLine>
          <QuoteLine m={m} />
        </div>
      )
    case "quote":
      return (
        <div className="flex flex-none flex-col gap-3">
          <dl className="m-0 flex flex-col">
            {m.rateRow ? <Row label="Rate">{m.rateRow}</Row> : null}
            <ImpactRow m={m} />
            {s.need ? (
              <HintLine>You need {formatNeed(s.need)} {m.pay.symbol} more</HintLine>
            ) : m.minReceived ? (
              <Row label="Min. received">{m.minReceived}</Row>
            ) : null}
            <Row label="Network fee">{m.feeText}</Row>
            <QuoteLine m={m} />
          </dl>
          <RouteBlock m={m} />
        </div>
      )
    default:
      return null
  }
}

function formatNeed(v: string): string {
  const [i, f = ""] = v.split(".")
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return `${grouped}.${(f + "00").slice(0, 2)}`
}
export { formatNeed }

/** Desktop limit rows: Expiry and Network fee. A hint replaces the Expiry row. */
export function LimitRows({ m, mobile }: { m: TicketModel; mobile?: boolean }) {
  const s = m.state
  if (s.details === "limitSkeleton" || m.state.kind === "limitFindingMarket") {
    return (
      <SkeletonGroup label="Loading market" className="flex flex-none flex-col">
        {[0, 1].map((i) => (
          <div key={i} className="flex h-5 items-center justify-between">
            <span className="text-fu-13 text-fu-text-2">{i === 0 ? "Expiry" : "Network fee"}</span>
            <Skeleton w={i === 0 ? 96 : 88} />
          </div>
        ))}
      </SkeletonGroup>
    )
  }
  if (s.details === "limitDash") {
    return (
      <dl className="m-0 flex flex-none flex-col">
        <Row label="Expiry" mobile={mobile}>{"–"}</Row>
        <Row label="Network fee" mobile={mobile}>{"–"}</Row>
      </dl>
    )
  }
  if (s.details === "none") {
    return s.kind === "limitBelowMin" ? (
      <p className="m-0 flex-none text-fu-13 leading-[18px] text-fu-text-2">Limit orders need at least {m.limitMarket?.minSize ? formatMin(m.limitMarket.minSize) : "[min]"} {m.baseSymbol}</p>
    ) : null
  }
  return (
    <dl className="m-0 flex flex-none flex-col">
      {s.need ? <HintLine>You need {formatNeed(s.need)} {m.pay.symbol} more</HintLine> : <Row label="Expiry">Until cancelled</Row>}
      <Row label="Network fee">{m.feeText}</Row>
      {s.noMon ? <HintLine action={<DepositLink />}>You have {s.monHave ?? "0.00"} MON</HintLine> : null}
    </dl>
  )
}

function formatMin(v: string): string {
  return v.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

// Progress ----------------------------------------------------------------------------------------------------------------

function toProgress(steps: StepRow[]): ProgressStep[] {
  return steps.map((s) => ({ id: s.id, label: s.label, status: s.status }))
}

/**
 * The step list of an order that runs. `size`: `pro` is 48px for 2 steps and replaces the button (desktop Pro), `lite` is the plain list
 * under the button of the Lite card, `mobile` is the 56px pill of TM-Buy-Submitting.
 */
export function StepsBlock({ steps, size, label }: { steps: StepRow[] | null; size: "pro" | "lite" | "mobile"; label?: string }) {
  const rows = steps ?? []
  if (rows.length === 0 && !label) {
    // The plan is still being built: one idle row keeps the place of the button.
    return <ProgressBlock steps={[{ id: "prepare", label: "Preparing order", status: "active" }]} className={blockClass(size)} />
  }
  return <ProgressBlock steps={label ? [{ id: "place", label, status: "active" }] : toProgress(rows)} className={blockClass(size)} />
}

/** The strip that replaces "Place limit order" while the order goes out (T-Limit-2-Processing, N-Limit-Placing-Mobile). Unfaded text. */
export function PlacingStrip({ mobile }: { mobile?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "flex w-full flex-none items-center justify-center gap-3 text-fu-text",
        mobile ? "mt-0 h-14 rounded-[28px] text-fu-16 font-bold" : "h-12 rounded-fu-pill px-4 text-fu-15 font-semibold"
      )}
    >
      <Spinner size={16} ring="var(--outline)" />
      Placing limit order
    </div>
  )
}

function blockClass(size: "pro" | "lite" | "mobile"): string {
  if (size === "lite") return "flex-none gap-2 bg-transparent px-1 pb-1.5 pt-1"
  if (size === "mobile") return "flex-none rounded-[28px] bg-transparent px-5 py-0 min-h-14 [&>div]:h-7 [&>div]:gap-3 [&>div]:text-fu-14"
  return "flex-none min-h-12 bg-transparent"
}

// Tokens -------------------------------------------------------------------------------------------------------------------

/** The chip of the mobile compact rows: h44, logo 24, 14px. */
export function MiniChip({ token, onClick, locked, disabled, label }: { token: TokenView; onClick?: () => void; locked?: boolean; disabled?: boolean; label: string }) {
  const body = (
    <>
      <TokenIcon src={token.logoUrl} symbol={token.unknown ? "?" : token.symbol} size={24} />
      {token.symbol}
      {!locked ? <IconChevronDown size={16} className="text-fu-text-2" /> : null}
    </>
  )
  if (locked) {
    return <span className="flex h-10 flex-none items-center gap-2 rounded-fu-pill bg-fu-hover pl-2 pr-3 text-fu-14 font-bold">{body}</span>
  }
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-11 flex-none items-center gap-1 rounded-fu-pill border-0 bg-fu-hover px-2 text-fu-14 font-bold text-fu-text enabled:hover:bg-fu-press disabled:opacity-40"
    >
      {body}
    </button>
  )
}

/**
 * The pay well. While it has focus it shows the raw text. When it loses focus it shows the amount grouped: Pro with 2 decimals at
 * least ("100.00", "1,000.00"), the Lite mobile screen as typed ("1,000"). The state of the draft always keeps the raw text.
 */
export function PayAmountField({
  display = "fixed2",
  value,
  onFocus,
  onBlur,
  locked,
  chipsOff,
  shortcuts,
  onShortcut,
  token,
  footer,
  size,
  ...rest
}: AmountFieldProps & { display?: "fixed2" | "grouped"; chipsOff?: boolean }) {
  const [focused, setFocused] = React.useState(false)
  const format = /^\d+\.?\d*$|^\.\d+$/.test(value) && (!focused || !!locked)
  const shown = format ? formatAmount(value.replace(/\.$/, "").replace(/^\./, "0."), { minDecimals: display === "fixed2" ? 2 : 0, maxDecimals: Math.max(rest.maxDecimals ?? 18, 2) }) : value
  // The kit well disables its chips together with the input. A loading wallet or a zero balance dims the chips only (the user can still
  // type), so those chips are drawn here, in the same slot and with the kit sizes.
  const own = !!chipsOff && !!shortcuts && shortcuts !== "none"
  const chips = own ? <ShortcutChips kind={shortcuts as "percent" | "half-max"} size={size ?? "sm"} /> : null
  const compact = size === "compact"
  return (
    <AmountField
      {...rest}
      size={size}
      locked={locked}
      value={shown}
      shortcuts={own ? "none" : shortcuts}
      onShortcut={onShortcut}
      token={compact && chips ? <>{chips}{token}</> : token}
      footer={!compact && chips ? <>{footer}{chips}</> : footer}
      onFocus={(e) => {
        setFocused(true)
        onFocus?.(e)
      }}
      onBlur={(e) => {
        setFocused(false)
        onBlur?.(e)
      }}
    />
  )
}

const CHIP_LABELS = {
  percent: ["25%", "50%", "75%", "Max"],
  "half-max": ["Half", "Max"],
} as const

/** Disabled amount chips: the kit chip sizes and the kit disabled look (40% opacity). */
function ShortcutChips({ kind, size }: { kind: "percent" | "half-max"; size: "auto" | "sm" | "lg" | "compact" }) {
  const compact = size === "compact"
  return (
    <div role="group" aria-label="Amount shortcuts" className={cn("flex", compact ? "flex-none gap-1" : "w-full gap-2", size === "lg" && "mt-1")}>
      {CHIP_LABELS[kind].map((label) => (
        <button
          key={label}
          type="button"
          disabled
          className={cn(
            "rounded-fu-pill border-0 bg-fu-hover font-semibold text-fu-text opacity-40",
            compact ? "h-11 flex-none px-3 text-fu-13" : "flex-1",
            size === "sm" && "h-7 text-fu-13",
            size === "lg" && "h-11 text-fu-15",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** The balance line while the pair or the wallet loads (N-Trade-Loading: a 72 x 12 bar, 128 wide on mobile). */
export function BalanceSkeleton({ w = 72 }: { w?: number }) {
  return (
    <span role="status" aria-label="Loading balance" className="flex items-center">
      <Skeleton w={w} h={12} />
    </span>
  )
}

/**
 * A token chip of the Pro desktop ticket. A token that no source knows shows its address with a "?" icon (N-Trade-NotFound). `plain` draws the
 * locked chip without its lock while the pair loads (N-Trade-Loading). Everything else is the kit chip.
 */
export function TicketTokenChip({ token, locked, plain, onClick, "aria-label": ariaLabel }: { token: TokenView; locked?: boolean; plain?: boolean; onClick?: () => void; "aria-label"?: string }) {
  if (!token.unknown && !plain) {
    return <TokenChip symbol={token.symbol} src={token.logoUrl} size="sm" tone="chip" locked={locked} onClick={onClick} aria-label={ariaLabel} />
  }
  return (
    <span aria-label={ariaLabel ?? `Locked to ${token.symbol}`} className="inline-flex h-9 flex-none items-center gap-2 rounded-fu-pill bg-fu-hover pl-1.5 pr-3 text-fu-14 font-bold text-fu-text">
      <TokenIcon src={token.logoUrl} symbol={token.unknown ? "?" : token.symbol} size={24} monogramTone={token.unknown ? "strong" : "muted"} />
      {token.symbol}
      {locked && !plain ? <IconLock size={14} className="text-fu-text-2" /> : null}
    </span>
  )
}

/** Rows under the receive well while the pair loads on mobile (N-Trade-Loading-Mobile): the route bar and two detail rows as bars. */
export function LoadingRows() {
  return (
    <SkeletonGroup label="Loading details" className="mt-3 flex h-[72px] flex-none flex-col justify-between">
      <div className="flex gap-0.5">
        <Skeleton w="60%" h={8} />
        <Skeleton w="40%" h={8} />
      </div>
      <div className="flex h-5 items-center justify-between">
        <Skeleton w={152} />
        <Skeleton w={96} />
      </div>
      <div className="flex h-5 items-center justify-between">
        <Skeleton w={184} />
        <Skeleton w={88} />
      </div>
    </SkeletonGroup>
  )
}

/** The receive number: grey tail on the last 3 characters, a skeleton while the quote loads. */
export function ReceiveText({ value, quoting, className, prefix, placeholder: empty = "0.00" }: { value: string; quoting?: boolean; className?: string; prefix?: string; placeholder?: string }) {
  if (quoting) return <Skeleton w={120} h={24} className={className} aria-label="Loading amount" />
  const placeholder = !value
  const { head, tail } = splitDim(value || empty, 3)
  return (
    <output aria-label="You receive estimate" className={cn("block min-w-0 truncate font-bold tabular-nums", placeholder ? "text-fu-text-2" : "text-fu-text", className)}>
      {!placeholder && prefix ? prefix : null}
      {head}
      {tail ? <span className="text-fu-text-2">{tail}</span> : null}
    </output>
  )
}

// Slippage -----------------------------------------------------------------------------------------------------------------------

/** The popover body of the desktop slippage controls. `SlippageEditor` sets the slippage for this order only. */
function SlippagePanel({ m, onInteractOutside }: { m: TicketModel; onInteractOutside?: React.ComponentProps<typeof PopoverContent>["onInteractOutside"] }) {
  const focusImpact = useTicketBridge((s) => s.slippageFocusImpact)
  return (
    <PopoverContent width={360} padding={20} align="end" onInteractOutside={onInteractOutside}>
      <SlippageEditor value={m.slippageBps} maxImpact={m.maxImpactBps} onChange={m.setSlippage} layout="desktop" focusImpact={focusImpact} />
    </PopoverContent>
  )
}

/** The slippage button of the Lite card: the sliders icon and the value. Desktop opens the popover, mobile the sheet. */
export function SlippagePill({ m, className }: { m: TicketModel; className?: string }) {
  const open = useTicketBridge((s) => s.slippageOpen)
  const setOpen = useTicketBridge((s) => s.setSlippageOpen)
  const pill = (
    <Button
      variant="secondary"
      size="sm"
      aria-label={`Slippage ${m.slippageText}%`}
      disabled={m.locked}
      onClick={m.desktop ? undefined : () => m.openSlippage("icon")}
      leadingIcon={<IconSliders size={14} className="text-fu-text-2" />}
      className={cn("gap-1.5 px-3", className)}
    >
      {m.slippageText}%
    </Button>
  )
  if (!m.desktop) return pill
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{pill}</PopoverTrigger>
      <SlippagePanel m={m} />
    </Popover>
  )
}

/** The one way from a desktop view to the other: "Pro" on the Lite card, "Lite" on the Pro ticket. */
export function ViewSwitch({ m, to, disabled = m.locked }: { m: TicketModel; to: "lite" | "pro"; disabled?: boolean }) {
  const Icon = to === "pro" ? IconDepth : IconFlip
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label={to === "pro" ? "Switch to the Pro view" : "Switch to the Lite view"}
      disabled={disabled}
      onClick={() => m.setTradeView(to)}
      leadingIcon={<Icon size={14} className="text-fu-text-2" />}
      className="gap-1.5 px-3"
    >
      {to === "pro" ? "Pro" : "Lite"}
    </Button>
  )
}

/** The gear of the desktop Pro ticket. */
export function SlippageGear({ m, size = 32, withValue = false }: { m: TicketModel; size?: 24 | 32 | 40; withValue?: boolean }) {
  const open = useTicketBridge((s) => s.slippageOpen)
  const setOpen = useTicketBridge((s) => s.setSlippageOpen)
  const valueRef = React.useRef<HTMLButtonElement>(null)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {withValue ? (
        // The value only: "Slippage" in full does not fit beside the Market and Limit tabs. A second click closes, like the gear.
        <button
          ref={valueRef}
          type="button"
          aria-label={`Slippage ${m.slippageText}%`}
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : m.openSlippage("icon"))}
          disabled={m.locked}
          className="flex h-8 min-w-0 items-center border-0 bg-transparent p-0 text-fu-13 text-fu-text-2"
        >
          <span className="truncate underline underline-offset-[3px]">{m.slippageText}%</span>
        </button>
      ) : null}
      <PopoverTrigger asChild>
        {/* Limit placing keeps the gear at full opacity (T-Limit-2-Processing). The popover cannot open while locked either way. */}
        <IconButton aria-label="Slippage settings" size={size} tone="ghost" className="flex-none" disabled={m.locked && !m.isLimit} inert={m.locked || undefined}>
          <IconGear size={18} />
        </IconButton>
      </PopoverTrigger>
      {/* A press on the value is not outside: its click toggles the popover. */}
      <SlippagePanel m={m} onInteractOutside={(e) => valueRef.current?.contains(e.target as Node) && e.preventDefault()} />
    </Popover>
  )
}

// Primary button -------------------------------------------------------------------------------------------------------------------

export function PrimaryAction({ m, size }: { m: TicketModel; size: "xl" | "3xl" }) {
  const s = m.state
  return (
    <Button
      variant="primary"
      size={size}
      fullWidth
      loading={s.busy}
      disabled={!s.enabled && !s.busy}
      onClick={() => void m.submit()}
      className={size === "3xl" ? "h-14" : undefined}
    >
      {s.label}
    </Button>
  )
}

export { IconCheck }
