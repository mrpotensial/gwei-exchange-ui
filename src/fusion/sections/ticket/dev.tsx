"use client"

/**
 * Development page of the ticket section (`/dev/ticket`). It mounts the real `OrderTicket` or `SwapCard` the way the boards frame
 * them, so a screenshot can be set beside a board. Query:
 *   layout=desktop|mobile   mode=pro|lite   base=<address>   quote=<address>   toast=<key>   crash=1
 * The data comes from the mock scenarios (`fusion:scenario`), see docs/frontend/12-ticket.md.
 * `toast=<key>` raises one toast of the catalogue (N-Order-Toasts-Errors, G-Toasts) with the copy of `copy.ts`.
 * `crash=1` mounts a child that throws inside `TicketBoundary`: the "The order form hit a problem" card (N-Order-States-More).
 */
import { useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { resetRegistryForTests, type Address } from "@/fusion/data"
import { NATIVE_ADDRESS } from "@/fusion/lib/constants"
import { useBookTap } from "@/fusion/state/bookTap"
import { toast } from "@/fusion/ui"

import { cancelledCopy, explorerAction, failedCopy, pendingCopy, placeFailedCopy, placedCopy, placingCopy, stillConfirmingCopy, successCopy, type OrderCopy } from "./copy"
import { OrderTicket, TicketBoundary } from "./OrderTicket"
import { SwapCard } from "./SwapCard"

const WMON = "0x3bd359C1119dA7Da1D913D1C4D2B7c461115433A" as Address
const USDC = "0x754704Bc059F8C67012fEd69BC8A327a5aafb603" as Address

// The generic swap text of G-Toasts is the Lite text. The Pro Buy and Sell lines have their own keys (`buying`, `selling`, ...).
const base = { mode: "lite", side: "buy", layout: "desktop" } as const
const SWAP0: OrderCopy = { ...base, kind: "swap", amountIn: "100", symbolIn: "USDC", symbolOut: "WMON" }
const BUY0: OrderCopy = { ...base, mode: "pro", kind: "swap", amountIn: "100", symbolIn: "USDC", symbolOut: "WMON" }
const SELL0: OrderCopy = { ...base, mode: "pro", side: "sell", kind: "swap", amountIn: "1000", symbolIn: "WMON", symbolOut: "USDC" }
const WRAP0: OrderCopy = { ...base, mode: "pro", kind: "wrap", amountIn: "100", symbolIn: "MON", symbolOut: "WMON" }
const UNWRAP0: OrderCopy = { ...base, mode: "pro", kind: "unwrap", amountIn: "1000", symbolIn: "WMON", symbolOut: "MON" }
const HASH = "0x7c1e0000000000000000000000000000000000000000000000000000000a94b0"

/** One toast of the catalogue for a key. The keys match the rows of N-Order-Toasts-Errors and G-Toasts. */
export function showCatalogueToast(key: string, layout: "desktop" | "mobile" = "desktop"): void {
  const L = (c: OrderCopy): OrderCopy => ({ ...c, layout })
  const SWAP = L(SWAP0), BUY = L(BUY0), SELL = L(SELL0), WRAP = L(WRAP0), UNWRAP = L(UNWRAP0)
  const link = explorerAction(`https://monadscan.com/tx/${HASH}`)
  const fail = (code: string, c: OrderCopy = SWAP) => failedCopy(c, { code, feeSpent: "0.0021", slippageBps: 50 }, layout)
  const retry = [{ label: "Retry", onClick: () => undefined, variant: "button" as const }]
  switch (key) {
    case "pending":
      return void toast.progress(pendingCopy(SWAP))
    case "success":
      return void toast.success({ ...successCopy(SWAP, "2903.7"), actions: link })
    case "reverted": {
      const f = fail("reverted")
      return void toast.error({ title: f.title, line: f.line, actions: retry })
    }
    case "nogas": {
      const f = fail("insufficient_gas")
      return void toast.error({ title: f.title, line: f.line, actions: [{ label: "Deposit MON", onClick: () => undefined, variant: "button" }] })
    }
    case "cancelled":
      return void toast.error({ ...cancelledCopy(SWAP), duration: 5000 })
    case "slow":
      return void toast.progress({ ...stillConfirmingCopy(layout), actions: link })
    case "buying":
      return void toast.progress(pendingCopy(BUY))
    case "selling":
      return void toast.progress(pendingCopy(SELL))
    case "litemobile":
      return void toast.progress(pendingCopy({ ...SWAP, layout: "mobile", amountIn: "1000", symbolIn: "MON", symbolOut: "USDC" }))
    case "buyfailed": {
      const f = fail("reverted", BUY)
      return void toast.error({ title: f.title, line: f.line, actions: retry })
    }
    case "sellfailed": {
      const f = fail("reverted", SELL)
      return void toast.error({ title: f.title, line: f.line, actions: retry })
    }
    case "buycancelled":
      return void toast.error({ ...cancelledCopy(BUY), duration: 5000 })
    case "retrying":
      return void toast.progress(pendingCopy(BUY))
    case "wrap":
      return void toast.progress(pendingCopy(WRAP))
    case "wrapdone":
      return void toast.success({ ...successCopy(WRAP, null), actions: link })
    case "unwrap":
      return void toast.progress(pendingCopy(UNWRAP))
    case "unwrapdone":
      return void toast.success({ ...successCopy(UNWRAP, null), actions: link })
    case "placing":
      return void toast.progress(placingCopy())
    case "placed":
      return void toast.success({ ...placedCopy({ side: "buy", size: "3030.30", baseSymbol: "WMON", rate: "0.033000" }), actions: link })
    case "placefailed": {
      const f = placeFailedCopy("above_max_size", { baseSymbol: "WMON", maxSize: null, minSize: null })
      return void toast.error({ ...f, actions: retry })
    }
    case "stack": {
      // The older toast first, the newer one a moment later, as a real session raises them.
      toast.error({ title: "Swap failed", line: "Price moved past your 0.5% slippage", actions: retry })
      setTimeout(() => toast.success({ title: "Limit order filled", line: "Bought 3,030.30 WMON at 0.033000", actions: link }), 500)
      return
    }
  }
}

/** A child that always throws on render, to reach the crash card. "Try again" mounts it again and the card stays. */
function Boom(): never {
  throw new Error("Development crash of the order form")
}

export function TicketDev() {
  const q = useSearchParams()
  const layout = q.get("layout") === "mobile" ? "mobile" : "desktop"
  const mode = q.get("mode") === "lite" ? "lite" : "pro"
  // Lite pays the quote token and receives the base token (the URL rule of `useTicket`), so the Lite default is MON to USDC (F-Swap-Mobile).
  const base = (q.get("base") as Address | null) ?? (mode === "lite" ? USDC : WMON)
  const quote = (q.get("quote") as Address | null) ?? (mode === "lite" ? (NATIVE_ADDRESS as Address) : USDC)
  const toastKey = q.get("toast")
  const crash = q.get("crash") === "1"
  useEffect(() => {
    if (!toastKey) return
    const id = setTimeout(() => showCatalogueToast(toastKey, layout), 600)
    return () => clearTimeout(id)
  }, [toastKey, layout])
  const pair = { base, quote }

  // Development switch for a screenshot script: `window.__ticketScenario({ swap: "noroute" })` changes the mock scenarios without a
  // reload. A page load takes long on a busy machine, so one page shows many states.
  const queryClient = useQueryClient()
  const [rev, setRev] = useState(0)
  useEffect(() => {
    const w = window as unknown as { __ticketScenario?: (scenario: Record<string, string>) => void; __ticketBookTap?: (price: string, side: "bid" | "ask") => void }
    // `window.__ticketBookTap("0.034", "ask")` does what a tap on an order book row does on the Trade page.
    w.__ticketBookTap = (price, side) => useBookTap.getState().tap(price, side)
    w.__ticketScenario = (scenario) => {
      try {
        window.localStorage.setItem("fusion:scenario", JSON.stringify({ auth: "loggedIn", ...scenario }))
      } catch {
        /* a blocked store keeps the old scenario */
      }
      resetRegistryForTests()
      queryClient.clear()
      setRev((r) => r + 1)
    }
    return () => {
      delete w.__ticketScenario
      delete w.__ticketBookTap
    }
  }, [queryClient])

  if (crash) {
    return layout === "desktop" ? (
      <div className="flex justify-end p-2">
        <div className="w-[340px]">
          <TicketBoundary layout="desktop">
            <Boom />
          </TicketBoundary>
        </div>
      </div>
    ) : (
      <div className="mx-auto w-[390px] px-4">
        <TicketBoundary layout="mobile">
          <Boom />
        </TicketBoundary>
      </div>
    )
  }
  if (mode === "lite") {
    return layout === "desktop" ? (
      <div className="flex min-h-[calc(100vh-96px)] items-start justify-center pb-2 pt-12">
        <SwapCard key={rev} pair={pair} layout="desktop" />
      </div>
    ) : (
      <div className="mx-auto flex h-[844px] w-[390px] flex-col">
        <SwapCard key={rev} pair={pair} layout="mobile" />
      </div>
    )
  }
  return layout === "desktop" ? (
    <div className="flex justify-end p-2">
      <div className="w-[340px]">
        <OrderTicket key={rev} pair={pair} layout="desktop" />
      </div>
    </div>
  ) : (
    <div className="mx-auto w-[390px] px-4">
      <OrderTicket key={rev} pair={pair} layout="mobile" />
    </div>
  )
}
