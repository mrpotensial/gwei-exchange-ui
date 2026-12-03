"use client"

/**
 * The price alert panel (N-Alerts-Create, N-Alerts-Permission and the two mobile boards). One component for two shells: the bell puts it in a
 * popover under the chart bell (desktop) and in a bottom sheet (mobile).
 *
 *   AlertHeader  title, "WMON / USDC · now 0.034336" and the close button
 *   AlertForm    notification block, condition, price field, chips, error line, note, "Create alert"
 *
 * State of the boards: `view: default | below | invalid | limit | created | closed` becomes the condition, the price text, the error line
 * and the open flag. `amode` and `mode` are one name here: `condition`. A price field that nobody touched shows the price 5% away from
 * the current price. A touched one keeps what the user typed. The distance label and the error follow the live price.
 */
import { useEffect, useId, useState, type FormEvent } from "react"

import {
  isServiceError,
  useAlertPermission,
  useAlerts,
  useCreateAlert,
  useEnablePush,
  usePairStats,
  usePairStream,
  type AlertCondition,
  type PairRef,
} from "@/fusion/data"
import { isDecimal } from "@/fusion/data/live/swap.math"
import { cn } from "@/fusion/lib/cn"
import { openLogin } from "@/fusion/state/overlays"
import { Button, IconAlertTriangle, IconArrowDown, IconArrowUp, IconButton, IconClose, Segmented, TokenIcon } from "@/fusion/ui"
import { GlyphAddToHome, GlyphShare } from "./glyphs"
import { CHIP_STEPS, CONDITIONS, COPY, DEFAULT_STEP, displayPrice, distanceLabel, fixedDecimal, limitPriceInput, limitText, priceAtPct, priceDecimals, priceIssue, setLine, wrongSideText } from "./model"
import { alertToasts } from "./toast-store"

export type PanelLayout = "desktop" | "mobile"

/** The current price of the pair and its labels, from the pair stats (`usePairStream` keeps them live). */
export function usePairQuote(pair: PairRef) {
  const stats = usePairStats(pair)
  return {
    now: stats.data?.price ?? null,
    label: stats.data?.pair.symbol ?? null,
    quoteSymbol: stats.data?.pair.quote.symbol ?? "",
    quoteLogo: stats.data?.pair.quote.logoUrl ?? null,
  }
}

// Header ------------------------------------------------------------------------------------------------------

export function AlertHeader({ pair, layout, titleId, onClose }: { pair: PairRef; layout: PanelLayout; titleId: string; onClose: () => void }) {
  const { now, label } = usePairQuote(pair)
  const desktop = layout === "desktop"
  const nowText = now ? displayPrice(now) : ""
  const subtitle = [label, nowText ? `now ${nowText}` : null].filter(Boolean).join(" · ")
  return (
    <div className={cn("flex items-start justify-between gap-3", !desktop && "items-center")}>
      <div className="flex min-w-0 flex-col">
        <h2 id={titleId} className={cn("m-0 font-bold text-fu-text", desktop ? "text-fu-16 leading-[22px]" : "text-fu-20 leading-[26px]")}>
          {COPY.title}
        </h2>
        {subtitle ? <span className={cn("text-fu-text-2", desktop ? "text-fu-13 leading-[18px]" : "text-fu-14 leading-5")}>{subtitle}</span> : null}
      </div>
      {desktop ? (
        <IconButton aria-label={COPY.close} size={32} tone="ghost" className="-mr-1 -mt-1" onClick={onClose}>
          <IconClose size={18} />
        </IconButton>
      ) : (
        <IconButton aria-label={COPY.close} size={44} tone="chip" onClick={onClose}>
          <IconClose size={20} />
        </IconButton>
      )}
    </div>
  )
}

// Notification block ------------------------------------------------------------------------------------------

function InstallBlock({ layout }: { layout: PanelLayout }) {
  const desktop = layout === "desktop"
  const id = useId()
  const step = cn("flex items-center gap-3", desktop ? "text-fu-14 leading-[22px]" : "text-fu-15 leading-[22px]")
  const num = "flex h-7 w-7 flex-none items-center justify-center rounded-fu-round text-fu-14 font-bold"
  return (
    <div className={cn("flex flex-none flex-col gap-3 p-4", desktop ? "rounded-fu-block" : "rounded-fu-panel")}>
      <p id={id} className="m-0 text-fu-16 font-bold leading-[22px]">
        {COPY.installTitle}
      </p>
      <ol aria-labelledby={id} className="m-0 flex list-none flex-col gap-3 p-0">
        <li className={step}>
          <span aria-hidden="true" className={num}>
            1
          </span>
          <span>
            Tap Share{" "}
            <span role="img" aria-label="Share" className="mx-0.5 inline-flex align-[-3px] text-fu-text">
              <GlyphShare size={18} />
            </span>{" "}
            in Safari&apos;s toolbar
          </span>
        </li>
        <li className={step}>
          <span aria-hidden="true" className={num}>
            2
          </span>
          <span>
            Choose <span className="font-bold">Add to Home Screen</span>{" "}
            <span aria-hidden="true" className="mx-0.5 inline-flex align-[-3px] text-fu-text">
              <GlyphAddToHome size={18} />
            </span>
          </span>
        </li>
      </ol>
      <p className="m-0 text-fu-14 leading-5 text-fu-text-2">{COPY.installUntil}</p>
    </div>
  )
}

function AskBlock({ layout }: { layout: PanelLayout }) {
  const desktop = layout === "desktop"
  const enable = useEnablePush()
  return (
    <div className={cn("flex flex-none flex-col gap-3", desktop ? "rounded-fu-block p-3" : "rounded-fu-panel p-4")}>
      <p className={cn("m-0 font-semibold", desktop ? "text-fu-14 leading-5" : "text-fu-16 leading-[22px]")}>{COPY.askText}</p>
      <Button variant="primary" size={desktop ? "md" : "lg"} fullWidth className={cn(desktop ? "font-bold" : "text-fu-15")} loading={enable.isPending} onClick={() => enable.mutate()}>
        {COPY.askButton}
      </Button>
      {enable.isError ? (
        <p role="alert" className="m-0 text-fu-13 leading-[18px] text-fu-down">
          {COPY.pushFailed}
        </p>
      ) : null}
    </div>
  )
}

function PermissionBlock({ layout }: { layout: PanelLayout }) {
  const permission = useAlertPermission().data
  if (permission === "needs_install") return <InstallBlock layout={layout} />
  if (permission === "default") return <AskBlock layout={layout} />
  if (permission === "denied") {
    return <p className={cn("m-0 flex-none text-fu-text-2", layout === "desktop" ? "text-fu-13 leading-[18px]" : "text-fu-14 leading-5")}>{COPY.denied}</p>
  }
  // granted: no block. unsupported: the browser cannot show notifications, so the panel stays plain (alerts show while Gwei is open).
  return null
}

// Form --------------------------------------------------------------------------------------------------------

export function AlertForm({ pair, layout, onCreated }: { pair: PairRef; layout: PanelLayout; onCreated: () => void }) {
  const desktop = layout === "desktop"
  const ids = { price: useId(), msg: useId() }
  const { now, quoteSymbol, quoteLogo } = usePairQuote(pair)
  usePairStream(pair)
  const list = useAlerts()
  const permission = useAlertPermission().data
  const create = useCreateAlert()

  const [condition, setCondition] = useState<AlertCondition>("above")
  /** `null` until the user types or taps a chip: the field shows the default price then. */
  const [typed, setTyped] = useState<string | null>(null)
  /** The current price that the default price and the chips measure from. It follows the live price until the user acts. */
  const [anchor, setAnchor] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  useEffect(() => {
    if (anchor === null && now) setAnchor(now)
  }, [anchor, now])

  const base = anchor ?? now
  const price = typed ?? (base ? priceAtPct(base, DEFAULT_STEP[condition]) : "")
  const limit = list.data?.limit ?? 0
  const atLimit = !!list.data && list.data.alerts.length >= list.data.limit
  // The server stores the price at the price decimals of the current price. The side check runs on that rounded value, so the field and the server agree.
  const dp = priceDecimals(now)
  const stored = isDecimal(price) ? fixedDecimal(price, dp) : price
  const issue = priceIssue(condition, stored, now)
  const wrongSide = issue === "wrong_side"
  const blocked = atLimit || issue !== null
  const errorText = atLimit ? limitText(limit) : wrongSide && now ? wrongSideText(condition, now) : serverError
  const asking = permission === "default"

  const pickCondition = (next: AlertCondition) => {
    setCondition(next)
    setTyped(null)
    setAnchor(now)
    setServerError(null)
  }
  const pickChip = (pct: number) => {
    if (!now) return
    setAnchor(now)
    setTyped(priceAtPct(now, pct))
    setServerError(null)
  }
  const onPrice = (raw: string) => {
    setTyped(limitPriceInput(raw, now))
    setServerError(null)
  }

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    if (blocked || create.isPending) return
    create.mutate(
      { pair, condition, price: stored, ...(now ? { now } : {}) },
      {
        onSuccess: (alert) => {
          alertToasts.set(setLine(alert.pairLabel, alert.condition, alert.price))
          onCreated()
        },
        onError: (error) => {
          if (isServiceError(error)) {
            if (error.code === "alert_wrong_side") {
              const at = typeof error.detail.now === "string" ? error.detail.now : now
              setServerError(at ? wrongSideText(condition, at) : COPY.createFailed)
              return
            }
            if (error.code === "alert_limit") {
              setServerError(limitText(limit || 20))
              return
            }
            if (error.code === "unauthenticated") {
              onCreated()
              openLogin({ reason: "alert" })
              return
            }
          }
          setServerError(COPY.createFailed)
        },
      }
    )
  }

  const distance = distanceLabel(price, now)
  const chips = CHIP_STEPS[condition]

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 text-left">
      <PermissionBlock layout={layout} />
      <Segmented
        aria-label="Condition"
        size={desktop ? "mobile" : "mobile-sm"}
        stretch
        value={condition}
        onValueChange={pickCondition}
        options={CONDITIONS.map((c) => ({
          value: c.value,
          label: c.label,
          icon: c.value === "above" ? <IconArrowUp size={16} strokeWidth={2} /> : <IconArrowDown size={16} strokeWidth={2} />,
        }))}
        className={cn("flex-none", desktop && "h-9")}
        itemClassName={cn("gap-2", desktop && "h-9 text-fu-14 font-bold")}
      />
      <div
        className={cn(
          "box-border flex flex-none flex-col rounded-fu-block bg-fu-chip",
          desktop ? "px-3 py-2" : "px-4 py-3",
          wrongSide ? "shadow-[inset_0_0_0_1px_var(--down)]" : "fu-well"
        )}
      >
        <div className={cn("flex items-center justify-between text-fu-text-2", desktop ? "h-[18px] text-fu-13" : "h-5 text-fu-14")}>
          <label htmlFor={ids.price}>{COPY.price}</label>
          <span>{distance}</span>
        </div>
        <div className={cn("flex items-center gap-2", desktop ? "h-11" : "h-14")}>
          <input
            id={ids.price}
            data-no-ring=""
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={price}
            onChange={(e) => onPrice(e.target.value)}
            aria-invalid={wrongSide || undefined}
            aria-describedby={ids.msg}
            className={cn(
              "min-w-0 flex-1 border-0 bg-transparent p-0 font-bold tabular-nums tracking-[-0.01em] text-fu-text outline-none",
              desktop ? "h-10 text-fu-28" : "h-14 text-fu-36"
            )}
          />
          {quoteSymbol ? (
            <span className={cn("flex flex-none items-center gap-2 rounded-fu-pill font-bold", desktop ? "h-8 pl-1 pr-3 text-fu-14" : "h-11 pl-2 pr-3 text-fu-16")}>
              <TokenIcon src={quoteLogo} symbol={quoteSymbol} size={desktop ? 24 : 28} />
              {quoteSymbol}
            </span>
          ) : null}
        </div>
      </div>
      <div role="group" aria-label="Price shortcuts" className="flex flex-none gap-2">
        {chips.map((pct) => {
          const value = now ? priceAtPct(anchor ?? now, pct) : null
          const on = value !== null && value === price
          const label = `${pct > 0 ? "+" : "-"}${Math.abs(pct)}%`
          return (
            <button
              key={pct}
              type="button"
              aria-pressed={on}
              aria-label={value ? `${label}, set price ${value}` : label}
              disabled={!now}
              onClick={() => pickChip(pct)}
              className={cn(
                "flex-1 rounded-fu-pill border-0 p-0 font-semibold disabled:cursor-default disabled:opacity-40",
                desktop ? "h-8 text-fu-13" : "h-11 text-fu-15",
                on ? "bg-fu-hover text-fu-text" : "bg-fu-chip text-fu-text-2 hover:bg-fu-hover"
              )}
            >
              {label}
            </button>
          )
        })}
      </div>
      <div id={ids.msg} className="flex flex-col gap-2">
        {errorText ? (
          <p role="alert" className={cn("m-0 flex items-start gap-2 font-semibold text-fu-down", desktop ? "text-fu-13 leading-5" : "text-fu-14 leading-5")}>
            <IconAlertTriangle size={desktop ? 16 : 18} className={cn("flex-none", desktop ? "mt-0.5" : "mt-px")} />
            <span>{errorText}</span>
          </p>
        ) : null}
        <p className={cn("m-0 text-fu-text-2", desktop ? "text-fu-13 leading-[18px]" : "text-fu-14 leading-5")}>{COPY.note}</p>
      </div>
      <Button
        type="submit"
        variant={asking && !blocked ? "pill" : "primary"}
        size={desktop ? "lg" : "2xl"}
        fullWidth
        disabled={blocked}
        loading={create.isPending}
        className={cn(!desktop && "text-fu-17")}
      >
        {COPY.create}
      </Button>
    </form>
  )
}
