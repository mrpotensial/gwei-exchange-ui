"use client"

/**
 * Development harness for the limit section: `/dev/limit`. Not part of the product (the page returns 404 in production).
 * It mounts the tables, the funds card and the toast gallery alone, so each board state can be reached with a mock scenario
 * and compared with its board. Query: `panel=open|history|funds|toasts`, `sub=orders|fills`, `layout=desktop|mobile`, `w=<panel width px>`, `pair=all`.
 * The Trade and Portfolio pages mount the same components.
 */
import { useSearchParams } from "next/navigation"
import { useEffect } from "react"

import type { LimitOrder } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { ToastView } from "@/fusion/ui"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"

import { MOCK_LIMIT_PAIR } from "@/fusion/data/fixtures/limit"

import { OrderFundsCard } from "./funds"
import { limitToast } from "./notify"
import { COPY, cancelFailedCopy, cancelledCopy, fillCopy, placeFailedCopy, placedCopy } from "./model"
import { OpenOrdersTable, OrderHistoryTable } from "./tables"

const ORDER: LimitOrder = {
  id: "o",
  pair: { base: "0x0", quote: "0x1" },
  pairLabel: "WMON / USDC",
  side: "buy",
  rate: "0.033000",
  size: "3030.30",
  filledSize: "0",
  filledPercent: 0,
  status: "open",
  createdAt: 0,
  placeTx: null,
  cancelTx: null,
  reserved: { amount: "100.00", symbol: "USDC", usd: null },
  reservedToken: "0x1",
}
const SELL: LimitOrder = { ...ORDER, side: "sell", rate: "0.035700", size: "1000.00", reserved: { amount: "1000.00", symbol: "WMON", usd: null } }
const PART = { ...ORDER, filledSize: "1212.12", filledPercent: 40 }
const SELL_PART = { ...SELL, filledSize: "400.00", filledPercent: 40 }
const FULL = { ...ORDER, filledSize: "3030.30", filledPercent: 100 }
const SELL_FULL = { ...SELL, filledSize: "1000.00", filledPercent: 100 }

const link = [{ label: "View on explorer", href: "#", variant: "link" as const }]
const retry = [{ label: "Retry", onClick: () => undefined, variant: "button" as const }]

type Card = { caption: string; kind: "success" | "progress" | "error"; title: string; line: string; actions?: Array<{ label: string; href?: string; onClick?: () => void; variant?: "link" | "button" }> }

function toastsFor(layout: "desktop" | "mobile") {
  const d = layout === "desktop"
  const withAfter = (c: { title: string; line: string }) => ({ ...c, line: d ? c.line : `${c.line}.` })
  const limit: Card[] = [
    { caption: "Placed. Rests until it fills or you cancel.", kind: "success", ...placedCopy(ORDER), actions: link },
    { caption: "Part of the order traded; the rest keeps resting.", kind: "success", ...fillCopy({ kind: "partial", order: PART, received: null }, "trade"), actions: link },
    { caption: "Fully filled. Shows on any page.", kind: "success", ...(d ? fillCopy({ kind: "filled", order: FULL, received: { amount: "3030.30", symbol: "WMON", usd: null } }, "trade") : withAfter(fillCopy({ kind: "filled", order: FULL, received: { amount: "3030.30", symbol: "WMON", usd: null } }, "trade"))), actions: link },
    { caption: "Place failed before sending.", kind: "error", ...placeFailedCopy("above_max_size", layout), actions: retry },
  ]
  const cancel: Card[] = [
    { caption: "Cancelled. The reserved funds go straight to the wallet.", kind: "success", ...(d ? cancelledCopy(ORDER) : withAfter(cancelledCopy(ORDER))), actions: link },
    {
      caption: "Cancel reverted, usually because it filled.",
      kind: "error",
      ...cancelFailedCopy(layout),
      actions: d ? retry : [...retry, { label: "Check History", onClick: () => undefined, variant: "link" as const }],
    },
  ]
  const more: Card[] = [
    { caption: "Placing, one step", kind: "progress", ...COPY.placing },
    { caption: "Cancelling", kind: "progress", ...COPY.cancelling },
    { caption: "Cancelled after a 40% fill", kind: "success", ...cancelledCopy({ reserved: { amount: "60.00", symbol: "USDC", usd: null }, filledPercent: 40 }), actions: link },
    { caption: "Sell placed", kind: "success", ...placedCopy(SELL), actions: link },
    { caption: "Sell 40% filled", kind: "success", ...fillCopy({ kind: "partial", order: SELL_PART, received: null }, "trade"), actions: link },
    { caption: "Sell filled", kind: "success", ...fillCopy({ kind: "filled", order: SELL_FULL, received: { amount: "35.70", symbol: "USDC", usd: null } }, "trade"), actions: link },
    { caption: "Sell cancelled", kind: "success", ...cancelledCopy({ reserved: { amount: "1000.00", symbol: "WMON", usd: null }, filledPercent: 0 }), actions: link },
  ]
  return { limit, cancel, more }
}

function Column({ title, note, cards, layout }: { title: string; note: string; cards: Card[]; layout: "desktop" | "mobile" }) {
  return (
    <section aria-label={title} className={cn("flex flex-none flex-col gap-4", layout === "desktop" ? "w-[448px]" : "w-[358px]")}>
      <div className="flex flex-col">
        <h2 className="m-0 text-fu-15 font-bold leading-5 text-fu-text">{title}</h2>
        <span className="text-fu-13 leading-[18px] text-fu-text-2">{note}</span>
      </div>
      {cards.map((c, i) => (
        <div key={i} className="flex flex-col gap-2">
          <span className="text-fu-13 leading-[18px] text-fu-text-2">{c.caption}</span>
          <ToastView kind={c.kind} title={c.title} line={c.line} actions={c.actions} layout={layout} />
        </div>
      ))}
    </section>
  )
}

/** The toast gallery in the layout of N-Order-Toasts-Limit (2280 x 960): five columns in one row. */
function ToastGallery() {
  const desktop = toastsFor("desktop")
  const mobile = toastsFor("mobile")
  return (
    <div className="flex items-start justify-center gap-8 px-6 py-8">
      <Column title="Limit order, desktop" note="Trade: top 68, right 436. Fills show on any page at the same spot." cards={desktop.limit} layout="desktop" />
      <Column title="Cancel, desktop" note="448 x 64. Errors keep Retry and the close button." cards={desktop.cancel} layout="desktop" />
      <Column title="Limit order, mobile" note="Top of the screen, 16 px gutters, 44 px targets." cards={mobile.limit} layout="mobile" />
      <Column title="Cancel, mobile" note="Same copy; the body can take a second sentence." cards={mobile.cancel} layout="mobile" />
      <Column title="Pending and Sell, desktop" note="Mobile uses the same titles and messages." cards={desktop.more} layout="desktop" />
    </div>
  )
}

/** Raise one real toast (the same calls the ticket and the tables make). The ids are stable, so a second call updates it. */
function useFire(fire: string | null, layout: "desktop" | "mobile") {
  useEffect(() => {
    const noop = () => undefined
    if (fire === "placing") limitToast.placing()
    else if (fire === "placed") limitToast.placed(ORDER, "#")
    else if (fire === "placeFailed") limitToast.placeFailed({ code: "above_max_size", layout, onRetry: noop })
    else if (fire === "cancelFailed") limitToast.cancelFailed({ layout, onRetry: noop, onCheckHistory: noop }, "limit-cancel-harness")
    else if (fire === "filledOther") limitToast.fill({ kind: "filled", order: FULL, received: { amount: "3030.30", symbol: "WMON", usd: null } }, "other", "#")
    else if (fire === "filled") limitToast.fill({ kind: "filled", order: FULL, received: { amount: "3030.30", symbol: "WMON", usd: null } }, "trade", "#")
  }, [fire, layout])
}

export function LimitHarness() {
  const params = useSearchParams()
  const isDesktop = useIsDesktop()
  const panel = params.get("panel") ?? "open"
  const sub = params.get("sub") === "fills" ? "fills" : "orders"
  const forced = params.get("layout")
  const layout: "desktop" | "mobile" = forced === "mobile" ? "mobile" : forced === "desktop" ? "desktop" : isDesktop ? "desktop" : "mobile"
  useFire(params.get("fire"), layout)

  if (panel === "toasts") return <ToastGallery />
  const body =
    panel === "history" ? <OrderHistoryTable layout={layout} sub={sub} /> : panel === "funds" ? <OrderFundsCard layout={layout} /> : <OpenOrdersTable layout={layout} pair={params.get("pair") === "all" ? undefined : MOCK_LIMIT_PAIR} />

  return layout === "desktop" ? (
    <div className="p-2">
      <div data-testid="limit-panel" style={{ width: Number(params.get("w")) || 768, height: Number(params.get("h")) || 168 }} className={cn("flex flex-col rounded-fu-panel px-4 pb-1 pt-[52px]", panel !== "funds" && "bg-fu-panel")}>
        {body}
      </div>
    </div>
  ) : (
    <div data-testid="limit-panel" className="flex flex-col gap-2 p-4">
      {body}
    </div>
  )
}
