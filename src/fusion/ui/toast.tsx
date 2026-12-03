"use client"

import * as React from "react"
import Link from "next/link"
import { cn } from "../lib/cn"
import { useIsDesktop } from "../lib/useIsDesktop"
import { layerClass } from "./layer"
import { Button, IconButton } from "./button"
import { IconCheck, IconClose, IconCross } from "./icons"
import { Spinner } from "./spinner"
import {
  getServerToasts,
  getToasts,
  placementOf,
  subscribeToasts,
  SUCCESS_DURATION_MS,
  toast,
  type ToastAction,
  type ToastData,
  type ToastIcon,
  type ToastKind,
  type ToastLayout,
  type ToastPlacement,
} from "./toast-store"

export { toast }
export type {
  ToastAction,
  ToastData,
  ToastIcon,
  ToastInput,
  ToastKind,
  ToastLayout,
  ToastPatch,
  ToastPlacement,
} from "./toast-store"

// Visual -----------------------------------------------------------------------------------------

export interface ToastViewProps {
  kind: ToastKind
  title: string
  line?: React.ReactNode
  /** Third text part (the pair and rate of a fill). */
  detail?: string
  /** Set the detail in the mono font. */
  detailMono?: boolean
  actions?: ToastAction[]
  /** Which size to draw. `desktop`: 448 x 64, one line. `mobile`: full width, wraps, 44px targets. */
  layout?: "desktop" | "mobile"
  /** Desktop shape (see `ToastLayout`). Default `inline`. */
  arrange?: ToastLayout
  /** Mobile only: `aside` puts the actions in the row before the close button. Default `below`. */
  mobileActions?: "below" | "aside"
  /** Lines of the reason on desktop before it is cut. Default 2. */
  lines?: 1 | 2 | 3
  /** Replaces the check or cross glyph. */
  icon?: ToastIcon
  /** Show the close button. */
  dismissible?: boolean
  onDismiss?: () => void
  /** Countdown bar (desktop success). `ms` is the duration; `key` restarts it. Pass `staticShare` to freeze at a share (kit page). */
  countdown?: { ms: number; key?: React.Key; staticShare?: number; /** The bar waits while the toast is held. */ paused?: boolean }
  className?: string
}

const CLAMP = { 1: "line-clamp-1", 2: "line-clamp-2", 3: "line-clamp-3" } as const

function variantOf(action: ToastAction): "button" | "link" {
  return action.variant ?? (action.href && !action.onClick ? "link" : action.onClick ? "button" : "link")
}

/** An internal path goes through the router. An outside link opens in a new tab when the action asks for it. */
function ActionAnchor({ action, className, children }: { action: ToastAction; className?: string; children: React.ReactNode }) {
  const href = action.href as string
  if (href.startsWith("/") && !action.external) {
    return (
      <Link href={href} onClick={action.onClick} className={className}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} onClick={action.onClick} className={className} {...(action.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {children}
    </a>
  )
}

function ActionView({ action, layout, stacked }: { action: ToastAction; layout: "desktop" | "mobile"; stacked?: boolean }) {
  const variant = variantOf(action)
  const desktop = layout === "desktop"
  if (variant === "button") {
    return (
      <Button
        variant="secondary"
        size={desktop ? "sm" : "lg"}
        className={desktop ? (stacked ? undefined : "px-3.5") : "px-[18px]"}
        onClick={action.href ? undefined : action.onClick}
        {...(action.href ? { asChild: true } : {})}
      >
        {action.href ? <ActionAnchor action={action}>{action.label}</ActionAnchor> : action.label}
      </Button>
    )
  }
  const cls = cn(
    "flex flex-none items-center whitespace-nowrap border-0 bg-transparent p-0 font-semibold text-fu-text underline decoration-fu-bar-2 decoration-1 underline-offset-[3px] hover:decoration-fu-text",
    desktop ? "text-fu-13 leading-5" : "h-11 px-2 text-fu-15"
  )
  return action.href ? (
    <ActionAnchor action={action} className={cls}>
      {action.label}
    </ActionAnchor>
  ) : (
    <button type="button" onClick={action.onClick} className={cls}>
      {action.label}
    </button>
  )
}

function CountdownBar({ countdown, className }: { countdown: NonNullable<ToastViewProps["countdown"]>; className: string }) {
  return (
    <div aria-hidden="true" className={cn("absolute h-[3px] overflow-hidden rounded-fu-pill bg-fu-chip", className)}>
      <div
        key={countdown.key}
        className="fu-countdown h-[3px] rounded-fu-pill bg-fu-text"
        style={
          countdown.staticShare !== undefined
            ? { width: `${countdown.staticShare * 100}%`, animation: "none" }
            : { animationDuration: `${countdown.ms}ms`, animationPlayState: countdown.paused ? "paused" : "running" }
        }
      />
    </div>
  )
}

/** One toast. The `Toaster` renders these from the store; the kit page renders them directly. */
export function ToastView({
  kind,
  title,
  line,
  detail,
  detailMono,
  actions = [],
  layout = "desktop",
  arrange = "inline",
  mobileActions = "below",
  lines = 2,
  icon: customIcon,
  dismissible,
  onDismiss,
  countdown,
  className,
}: ToastViewProps) {
  const desktop = layout === "desktop"
  const showDismiss = dismissible ?? (kind === "error" || !desktop)
  const role = kind === "error" ? "alert" : "status"
  const glyph = desktop ? 16 : 20
  const stroke = desktop ? 2.25 : 1.75
  const circle =
    kind === "progress" && !customIcon ? (
      <Spinner size={glyph} ring={desktop ? "var(--hover)" : "var(--radio-ring)"} />
    ) : customIcon ? (
      customIcon(glyph, desktop ? 2 : 1.75)
    ) : kind === "success" ? (
      <IconCheck size={glyph} strokeWidth={stroke} />
    ) : (
      <IconCross size={glyph} strokeWidth={stroke} />
    )
  const dismissButton = (cls?: string) => (
    <IconButton aria-label="Dismiss notification" size={32} tone="ghost" className={cls} onClick={onDismiss}>
      <IconClose size={16} />
    </IconButton>
  )

  if (desktop && arrange === "pill") {
    // G-Faucet success: a pill with a light check, one title, a link and the close button.
    return (
      <div
        role={role}
        className={cn("fu-toast-enter box-border flex min-w-[360px] max-w-full items-center gap-3 rounded-fu-pill bg-fu-panel py-2 pl-4 pr-2 text-fu-text shadow-fu-toast", className)}
      >
        <span aria-hidden="true" className="flex h-6 w-6 flex-none items-center justify-center rounded-fu-round bg-fu-text text-fu-ground">
          {customIcon ? customIcon(16, 1.75) : <IconCheck size={16} strokeWidth={1.75} />}
        </span>
        <span className="min-w-0 flex-1 truncate text-fu-14 font-semibold">{title}</span>
        {actions.map((a, i) => (
          <ActionView key={i} action={{ ...a, variant: "link" }} layout="desktop" />
        ))}
        {showDismiss && dismissButton("h-9 w-9")}
      </div>
    )
  }

  if (desktop && arrange === "compact") {
    // N-Alerts-List "Alert removed": a check, the title and one button. No close button, no bar.
    return (
      <div role={role} className={cn("fu-toast-enter box-border flex w-[448px] max-w-full items-center gap-3 rounded-fu-panel bg-fu-panel py-3 pl-4 pr-3 text-fu-text shadow-fu-toast", className)}>
        <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
          {circle}
        </span>
        <span className="min-w-0 flex-1 text-fu-15 font-bold leading-5">{title}</span>
        {actions.map((a, i) => (
          <button
            key={i}
            type="button"
            onClick={a.onClick}
            className="h-9 flex-none cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-4 text-fu-13 font-semibold text-fu-text hover:bg-fu-hover"
          >
            {a.label}
          </button>
        ))}
        {showDismiss && dismissButton("-mr-1")}
      </div>
    )
  }

  if (desktop && arrange === "stacked") {
    // N-Account-Welcome: icon, text and close on the first row, the actions on their own row, indented 40 px.
    const bar = countdown !== undefined
    return (
      <div
        role={role}
        className={cn(
          "fu-toast-enter relative box-border flex w-[448px] max-w-full flex-col rounded-fu-panel bg-fu-panel p-4 text-fu-text shadow-fu-toast",
          bar ? "gap-2 pb-5" : "gap-3",
          className
        )}
      >
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
            {circle}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-fu-15 font-bold leading-5">{title}</span>
            {line && <span className={cn("text-fu-13 leading-[18px] text-fu-text-2", CLAMP[lines])}>{line}</span>}
          </div>
          {showDismiss && dismissButton("-mr-1 -mt-0.5")}
        </div>
        {(actions.length > 0 || detail) && (
          <div className="flex items-center justify-between gap-4 pl-10">
            <div className="flex items-center gap-4">
              {actions.map((a, i) => (
                <ActionView key={i} action={a} layout="desktop" stacked />
              ))}
            </div>
            {detail && (
              <span className={cn("min-w-0 truncate text-fu-text-2", detailMono ? "font-fu-mono text-fu-12" : "text-fu-13")}>{detail}</span>
            )}
          </div>
        )}
        {bar && <CountdownBar countdown={countdown} className="bottom-2 left-4 right-4" />}
      </div>
    )
  }

  if (desktop) {
    // Actions: a link sits at the end; a button sits before the close button.
    return (
      <div
        role={role}
        className={cn(
          "fu-toast-enter relative box-border flex min-h-16 w-[448px] max-w-full items-center gap-3 rounded-fu-panel bg-fu-panel py-3 pl-5 text-fu-text shadow-fu-toast",
          showDismiss ? "pr-3" : "pr-4",
          className
        )}
      >
        <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
          {circle}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-fu-15 font-bold leading-5">{title}</span>
          {line && <span className={cn("text-fu-13 leading-[18px] text-fu-text-2", CLAMP[lines])}>{line}</span>}
          {detail && <span className={cn("truncate text-fu-13 leading-[18px] text-fu-text-2", detailMono && "font-fu-mono text-fu-12")}>{detail}</span>}
        </div>
        {actions.map((a, i) => (
          <ActionView key={i} action={a} layout="desktop" />
        ))}
        {showDismiss && dismissButton()}
        {countdown && <CountdownBar countdown={countdown} className="bottom-1.5 left-5 right-5" />}
      </div>
    )
  }

  if (arrange === "compact") {
    // N-Alerts-List-Mobile "Alert removed": a 28 px check, the title and a 44 px button.
    return (
      <div role={role} className={cn("fu-toast-enter box-border flex items-center gap-3 rounded-fu-panel bg-fu-panel py-3 pl-4 pr-3 text-fu-text shadow-fu-toast", className)}>
        <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
          {customIcon ? customIcon(16, 2) : <IconCheck size={16} strokeWidth={2} />}
        </span>
        <span className="min-w-0 flex-1 text-fu-15 font-bold leading-5">{title}</span>
        {actions.map((a, i) => (
          <button
            key={i}
            type="button"
            onClick={a.onClick}
            className="h-11 flex-none cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-5 text-fu-15 font-semibold text-fu-text hover:bg-fu-hover"
          >
            {a.label}
          </button>
        ))}
      </div>
    )
  }

  const aside = mobileActions === "aside"
  const buttons = actions.filter((a) => variantOf(a) === "button")
  const links = actions.filter((a) => !buttons.includes(a))
  // A link keeps a 44 px target but takes the 28 px of the board: it overlaps the line above and the padding below.
  const linkCls =
    "-mb-2 -ml-2 -mt-1 flex min-h-11 items-center self-start rounded-fu-pill px-2 text-fu-14 font-semibold leading-5 text-fu-text underline underline-offset-[3px]"
  return (
    <div
      role={role}
      className={cn(
        "fu-toast-enter relative box-border flex gap-3 rounded-fu-panel bg-fu-panel py-3 pl-3 pr-2 text-fu-text shadow-fu-toast",
        aside ? "items-center" : "items-start",
        className
      )}
    >
      <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
        {circle}
      </span>
      <div className={cn("flex min-w-0 flex-1 flex-col", !aside && "pt-0.5")}>
        <span className="text-fu-16 font-bold leading-5">{title}</span>
        {line && <span className="text-fu-14 leading-5 text-fu-text-2">{line}</span>}
        {detail && <span className={cn("text-fu-14 leading-5 text-fu-text-2", detailMono && "font-fu-mono text-fu-13")}>{detail}</span>}
        {!aside && buttons.length > 0 && (
          <div className="mt-2 flex items-center gap-2">
            {buttons.map((a, i) => (
              <ActionView key={`b${i}`} action={a} layout="mobile" />
            ))}
            {links.map((a, i) => (
              <ActionView key={`l${i}`} action={a} layout="mobile" />
            ))}
          </div>
        )}
        {!aside &&
          buttons.length === 0 &&
          links.map((a, i) =>
            a.href ? (
              <ActionAnchor key={i} action={a} className={linkCls}>
                {a.label}
              </ActionAnchor>
            ) : (
              <button key={i} type="button" onClick={a.onClick} className={cn(linkCls, "border-0 bg-transparent")}>
                {a.label}
              </button>
            )
          )}
      </div>
      {aside &&
        actions.map((a, i) => (
          <ActionView key={i} action={a} layout="mobile" />
        ))}
      {showDismiss && (
        <IconButton aria-label="Dismiss" size={44} tone="ghost" onClick={onDismiss}>
          <IconClose size={20} />
        </IconButton>
      )}
    </div>
  )
}

// Toaster ----------------------------------------------------------------------------------------

export interface ToasterProps {
  /**
   * Desktop position of the `top-right` placement, from the top right corner, in px. Trade Pro: `{ top: 68, right: 436 }`.
   * Trade Lite: `{ top: 76, right: 16 }`. The shell sets it for each page. Default `{ top: 68, right: 16 }`.
   */
  desktopPosition?: { top: number; right: number }
  className?: string
}

/** Desktop spots that are not the page corner. `top-centre` is 360 px wide (N-Limit-Filled-Markets). `bottom-centre` sits above the status bar (G-Faucet). */
const FIXED_SPOT: Record<Exclude<ToastPlacement, "top-right">, React.CSSProperties> = {
  "top-centre": { top: 72, left: "50%", width: 360, transform: "translateX(-50%)" },
  "bottom-centre": { bottom: 56, left: "50%", width: "max-content", maxWidth: "calc(100vw - 32px)", transform: "translateX(-50%)" },
}

/**
 * Renders the toast stacks from the store. Mount it once in the shell. At 1024px and wider each placement is one stack
 * at its spot (`top-right` at `desktopPosition`); below that every toast uses the mobile layout in one stack at the top of the
 * screen (8px from the top, 16px gutters). Swipe up closes the newest toast on mobile.
 */
export function Toaster({ desktopPosition = { top: 68, right: 16 }, className }: ToasterProps) {
  const toasts = React.useSyncExternalStore(subscribeToasts, getToasts, getServerToasts)
  const desktop = useIsDesktop()
  if (toasts.length === 0) return null
  const groups = new Map<ToastPlacement, ToastData[]>()
  for (const t of toasts) {
    const spot = desktop ? placementOf(t) : "top-right"
    groups.set(spot, [...(groups.get(spot) ?? []), t])
  }
  return (
    <>
      {[...groups].map(([spot, list]) => (
        <ToastStack key={spot} spot={spot} list={list} desktop={desktop} desktopPosition={desktopPosition} className={className} />
      ))}
    </>
  )
}

function ToastStack({
  spot,
  list,
  desktop,
  desktopPosition,
  className,
}: {
  spot: ToastPlacement
  list: ToastData[]
  desktop: boolean
  desktopPosition: { top: number; right: number }
  className?: string
}) {
  const swipe = React.useRef<number | null>(null)
  const top = list[list.length - 1]
  const hasBack = list.length > 1
  // The close timer waits while the pointer (mouse or pen) or the keyboard focus is on the toast.
  const holds = React.useRef({ hover: false, focus: false })
  const heldId = React.useRef<string | null>(null)
  const [held, setHeld] = React.useState(false)
  const topId = top.id
  const syncHold = React.useCallback(() => {
    const want = holds.current.hover || holds.current.focus ? topId : null
    if (heldId.current && heldId.current !== want) toast.resume(heldId.current)
    if (want) toast.pause(want)
    heldId.current = want
    setHeld(want !== null)
  }, [topId])
  // A newer toast under the pointer takes over the hold from the older one.
  React.useEffect(() => {
    syncHold()
  }, [syncHold])
  React.useEffect(
    () => () => {
      if (heldId.current) toast.resume(heldId.current)
    },
    []
  )
  const onPointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return
    holds.current.hover = true
    syncHold()
  }
  const onPointerLeave = () => {
    holds.current.hover = false
    syncHold()
  }
  const onFocus = () => {
    holds.current.focus = true
    syncHold()
  }
  const onBlur = (e: React.FocusEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    holds.current.focus = false
    syncHold()
  }
  const onPointerDown = (e: React.PointerEvent) => {
    swipe.current = e.clientY
  }
  const onPointerUp = (e: React.PointerEvent) => {
    if (swipe.current !== null && e.clientY - swipe.current < -48 && !desktop) toast.dismiss(top.id)
    swipe.current = null
  }
  const style: React.CSSProperties = !desktop
    ? { top: "calc(8px + env(safe-area-inset-top))", left: 16, right: 16 }
    : spot === "top-right"
      ? { top: desktopPosition.top, right: desktopPosition.right, width: 448 }
      : FIXED_SPOT[spot]
  return (
    <div className={cn(layerClass, "pointer-events-none fixed z-fu-toast", className)} style={style}>
      <div
        className="pointer-events-auto relative"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onFocus={onFocus}
        onBlur={onBlur}
        style={{ touchAction: "pan-x" }}
      >
        {hasBack && (
          // The older toast peeks 8 px below the newest one, inset 8 px on each side (about 0.96 scale).
          <div aria-hidden="true" className="absolute -bottom-2 left-2 right-2 top-2 rounded-fu-panel bg-fu-panel shadow-fu-toast" />
        )}
        <ToastItem key={top.id} data={top} held={held} layout={desktop ? "desktop" : "mobile"} fill={desktop && spot !== "bottom-centre"} />
      </div>
    </div>
  )
}

function ToastItem({ data, layout, fill, held }: { data: ToastData; layout: "desktop" | "mobile"; fill: boolean; held: boolean }) {
  const ms = data.duration !== undefined ? data.duration : data.kind === "success" ? SUCCESS_DURATION_MS : null
  const bar = layout === "desktop" && ms !== null && data.countdown !== false && (data.layout === undefined || data.layout === "inline" || data.layout === "stacked")
  return (
    <ToastView
      kind={data.kind}
      title={data.title}
      line={data.line}
      detail={data.detail}
      detailMono={data.detailMono}
      actions={data.actions}
      layout={layout}
      arrange={data.layout}
      mobileActions={data.mobileActions}
      lines={data.lines}
      icon={data.icon}
      dismissible={data.dismissible}
      onDismiss={() => toast.dismiss(data.id)}
      countdown={bar && ms !== null ? { ms, key: data.rev, paused: held } : undefined}
      className={fill ? "w-full" : undefined}
    />
  )
}
