import type * as React from "react"

/**
 * Toast store and API (DESIGN-SYSTEM 3.9). It lives outside React so any code can call it:
 *
 *   const id = toast.progress({ title: "Swapping 1,000 MON", line: "For USDC, waiting for confirmation" })
 *   toast.update(id, { kind: "success", title: "Swap complete", line: "Received 34.23 USDC for 1,000 MON",
 *                      actions: [{ label: "View on explorer", href: explorerUrl, external: true }] })
 *   toast.error({ title: "Swap failed", line: "Price moved past your 0.5% slippage",
 *                 actions: [{ label: "Retry", onClick: retry }] })
 *
 * At most 2 toasts live in one placement: the newest is on top and the older one peeks behind it. A success
 * toast closes after 5 seconds. A progress toast stays until `update` or `dismiss`. An error toast
 * stays until the user closes it.
 *
 * Shape options (all optional): `layout`, `placement`, `detail`, `countdown`, `dismissible`, `lines`, `icon`.
 * Every board toast can be drawn with them (see docs/frontend/02-design-system.md, "Toast API").
 */

export type ToastKind = "success" | "progress" | "error"

/**
 * Desktop shape of the toast. Below 1024px every toast uses the mobile card.
 * - `inline` (default): one row, 448 x 64, action at the end (N-Order-Toasts-Errors).
 * - `stacked`: icon, text and close on the first row, the action on its own row under the text, indented 40 px (N-Account-Welcome).
 * - `compact`: title only with one button at the end, 60 px (N-Alerts-List "Alert removed" with Undo).
 * - `pill`: a pill with a light check, one title and a link (G-Faucet success).
 */
export type ToastLayout = "inline" | "stacked" | "compact" | "pill"

/** Where the toast sits on desktop. Below 1024px every placement shows at the top of the screen. */
export type ToastPlacement = "top-right" | "top-centre" | "bottom-centre"

/** Draws the glyph of a custom icon. `size` and `strokeWidth` follow the toast size (16 on desktop, 20 on mobile). */
export type ToastIcon = (size: number, strokeWidth: number) => React.ReactNode

export interface ToastAction {
  label: string
  onClick?: () => void
  href?: string
  /** Open `href` in a new tab. */
  external?: boolean
  /** `button`: grey pill (Retry, Deposit MON). `link`: underlined text (View on explorer, Slippage). Default `link` for an href and `button` for onClick. */
  variant?: "button" | "link"
}

export interface ToastInput {
  /** Use the same id again to replace a toast instead of adding one. */
  id?: string
  /** State plus object: "Swap complete", "Swapping 1,000 MON". */
  title: string
  /** Reason or detail. */
  line?: React.ReactNode
  actions?: ToastAction[]
  /** Milliseconds until it closes. `null` keeps it open. Default 5000 for success and `null` otherwise. */
  duration?: number | null
  /** Show the close button. Default: errors always, mobile every kind, desktop no other kind. */
  dismissible?: boolean
  onDismiss?: () => void
  /** Desktop shape. Default `inline`. */
  layout?: ToastLayout
  /** Mobile only. `below` (default) puts the actions under the text. `aside` puts them in the row, before the close button (N-Account-Welcome-Mobile). */
  mobileActions?: "below" | "aside"
  /** Desktop spot. Default `top-right` (the shell sets its position for the page). `top-centre`: 360 px wide, centred, top 72 (N-Limit-Filled-Markets). `bottom-centre`: above the status bar (G-Faucet). */
  placement?: ToastPlacement
  /** Third text part, at the end of the action row on a stacked toast and under the line on the others. "WMON / USDC · 0.033000". */
  detail?: string
  /** Set the detail in the mono font (a short hash). */
  detailMono?: boolean
  /** `false` hides the countdown bar of a desktop success toast. */
  countdown?: boolean
  /** Lines of the reason on desktop before it is cut. Default 2. */
  lines?: 1 | 2 | 3
  /** Replaces the check or cross glyph in the circle (the bell of an alert). */
  icon?: ToastIcon
}

export interface ToastData extends Omit<ToastInput, "id"> {
  id: string
  kind: ToastKind
  /** Changes on every update. The countdown bar restarts when it changes. */
  rev: number
  createdAt: number
}

export const SUCCESS_DURATION_MS = 5000
const MAX_VISIBLE = 2

type Listener = () => void

let state: ToastData[] = []
let counter = 0
const listeners = new Set<Listener>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
/** When each running timer fires. */
const deadlines = new Map<string, number>()
/** Toasts the pointer or the keyboard focus is on: their timer waits (WCAG 2.2.1, timing adjustable). */
const held = new Set<string>()
/** Time left on a held toast. */
const remaining = new Map<string, number>()

function emit(next: ToastData[]): void {
  state = next
  listeners.forEach((l) => l())
}

function clearTimer(id: string): void {
  const t = timers.get(id)
  if (t !== undefined) clearTimeout(t)
  timers.delete(id)
  deadlines.delete(id)
  remaining.delete(id)
}

function start(id: string, ms: number): void {
  deadlines.set(id, Date.now() + ms)
  timers.set(
    id,
    setTimeout(() => dismiss(id), ms)
  )
}

function durationFor(t: Pick<ToastData, "kind" | "duration">): number | null {
  if (t.duration !== undefined) return t.duration
  return t.kind === "success" ? SUCCESS_DURATION_MS : null
}

function arm(t: ToastData): void {
  clearTimer(t.id)
  const ms = durationFor(t)
  if (ms === null || typeof window === "undefined") return
  // A toast that is held when it is updated starts again with its full time, once it is let go.
  if (held.has(t.id)) remaining.set(t.id, ms)
  else start(t.id, ms)
}

/** Stop the close timer while the pointer or the focus is on the toast. Safe to call twice. */
function pause(id: string): void {
  if (held.has(id)) return
  held.add(id)
  const at = deadlines.get(id)
  if (at === undefined) return
  const left = Math.max(0, at - Date.now())
  const t = timers.get(id)
  if (t !== undefined) clearTimeout(t)
  timers.delete(id)
  deadlines.delete(id)
  remaining.set(id, left)
}

/** Let the close timer run again with the time that was left. */
function resume(id: string): void {
  if (!held.delete(id)) return
  const left = remaining.get(id)
  remaining.delete(id)
  if (left !== undefined && state.some((t) => t.id === id)) start(id, left)
}

export function placementOf(t: Pick<ToastData, "placement">): ToastPlacement {
  return t.placement ?? "top-right"
}

function add(kind: ToastKind, input: ToastInput): string {
  const id = input.id ?? `toast-${Date.now().toString(36)}-${++counter}`
  const prev = state.find((t) => t.id === id)
  const data: ToastData = { ...input, id, kind, rev: (prev?.rev ?? 0) + 1, createdAt: prev?.createdAt ?? Date.now() }
  let next = prev ? state.map((t) => (t.id === id ? data : t)) : [...state, data]
  // Keep the newest MAX_VISIBLE of each placement. A dropped toast loses its timer.
  const spot = placementOf(data)
  for (;;) {
    const same = next.filter((t) => placementOf(t) === spot)
    if (same.length <= MAX_VISIBLE) break
    clearTimer(same[0].id)
    held.delete(same[0].id)
    next = next.filter((t) => t.id !== same[0].id)
  }
  emit(next)
  arm(data)
  return id
}

export type ToastPatch = Partial<Omit<ToastInput, "id">> & { kind?: ToastKind }

function update(id: string, patch: ToastPatch): void {
  const prev = state.find((t) => t.id === id)
  if (!prev) return
  const { kind = prev.kind, ...rest } = patch
  // A new kind without a new duration gets the default for that kind.
  const next: ToastData = { ...prev, ...rest, kind, rev: prev.rev + 1 }
  if (kind !== prev.kind && patch.duration === undefined) delete next.duration
  emit(state.map((t) => (t.id === id ? next : t)))
  arm(next)
}

function dismiss(id?: string): void {
  if (id === undefined) {
    const all = state
    timers.forEach((t) => clearTimeout(t))
    timers.clear()
    deadlines.clear()
    remaining.clear()
    held.clear()
    emit([])
    all.forEach((t) => t.onDismiss?.())
    return
  }
  const prev = state.find((t) => t.id === id)
  if (!prev) return
  clearTimer(id)
  held.delete(id)
  emit(state.filter((t) => t.id !== id))
  prev.onDismiss?.()
}

export const toast = {
  success: (input: ToastInput): string => add("success", input),
  progress: (input: ToastInput): string => add("progress", input),
  error: (input: ToastInput): string => add("error", input),
  update,
  dismiss,
  pause,
  resume,
}

// React binding (useSyncExternalStore) ---------------------------------------------------------

export function subscribeToasts(l: Listener): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export function getToasts(): ToastData[] {
  return state
}
const EMPTY: ToastData[] = []
export function getServerToasts(): ToastData[] {
  return EMPTY
}
