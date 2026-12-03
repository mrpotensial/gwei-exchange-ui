/**
 * The running-plan store: which write plans are building or running right now, in any section.
 *
 *   beginPlan() / endPlan(id)   `usePlanRunner` calls them around every build and run (data layer, not UI)
 *   isAnyPlanRunning()          plain read for adapters (`wallet.setActive`, `wallet.create`, `settings.setNetwork`)
 *   useAnyPlanRunning()         hook for UI: the account menu, the account sheet, the wallets list and the network chip lock while true
 *
 * Why: a plan signs several transactions one after the other. A wallet switch, a new wallet or a network switch (it reloads
 * the page) in the middle would split the plan. Each plan also pins its signer (see `sendTransaction`), so this lock is the
 * visible half of that rule.
 *
 *   markBalancesChanged() / takeBalancesChanged()
 *               a plan that confirmed a transaction marks the balances as changed; the next balances read takes the mark and
 *               asks the route for fresh data (`fresh=1`). Normal polls and mounts leave the route's 10 s cache on.
 *
 * While a plan runs the page asks the browser to confirm before it closes or reloads (`beforeunload`).
 */
import { create } from "zustand"

import { ServiceError } from "../data/types"

interface PlansState {
  /** Ids of the plans that are building or running. */
  ids: readonly number[]
}

export const usePlansStore = create<PlansState>(() => ({ ids: [] }))

let seq = 0

function warnBeforeUnload(event: BeforeUnloadEvent): void {
  event.preventDefault()
  // Some browsers need a return value to show the prompt.
  event.returnValue = ""
}

function syncGuard(running: boolean): void {
  if (typeof window === "undefined") return
  window.removeEventListener("beforeunload", warnBeforeUnload)
  if (running) window.addEventListener("beforeunload", warnBeforeUnload)
}

/** Mark one plan as running. Returns the id to pass to `endPlan`. */
export function beginPlan(): number {
  seq += 1
  const id = seq
  usePlansStore.setState((s) => ({ ids: [...s.ids, id] }))
  syncGuard(true)
  return id
}

/** Mark that plan as finished. Safe to call twice. */
export function endPlan(id: number): void {
  usePlansStore.setState((s) => ({ ids: s.ids.filter((x) => x !== id) }))
  syncGuard(usePlansStore.getState().ids.length > 0)
}

/** True while any plan builds or runs. */
export function isAnyPlanRunning(): boolean {
  return usePlansStore.getState().ids.length > 0
}

/** Hook form of `isAnyPlanRunning`. */
export function useAnyPlanRunning(): boolean {
  return usePlansStore((s) => s.ids.length > 0)
}

/** Adapters call this before a wallet switch, a new wallet or a network switch. Throws `unavailable` while a plan runs. */
export function assertNoPlanRunning(action: string): void {
  if (isAnyPlanRunning()) {
    throw new ServiceError("unavailable", `A transaction is in progress. Wait for it to finish, then ${action}.`, { retryable: true })
  }
}

/** How long balances reads skip the route cache after a confirmed plan. Several queries refetch at once (the top-bar net worth,
 *  the ticket, the portfolio rows), so the mark is a short window that every read in it uses, not a one-shot. */
const CHANGED_WINDOW_MS = 15_000
let balancesChangedAt = 0

/** A plan confirmed at least one transaction: balances reads in the next 15 s skip the route cache. */
export function markBalancesChanged(): void {
  balancesChangedAt = Date.now()
}

/** True for 15 s after `markBalancesChanged()`. Every balances read in that window sends `fresh=1`. */
export function takeBalancesChanged(): boolean {
  return balancesChangedAt > 0 && Date.now() - balancesChangedAt < CHANGED_WINDOW_MS
}
