import * as React from "react"
import { cn } from "../lib/cn"
import { formatHf, hfFill, hfTier, HF_SCALE_LIQUIDATION, hfScale, liquidationDropText, parseHf, type HfInput } from "../lib/hf"
import { IconArrowRight } from "./icons"

export interface LiquidationRiskBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value: HfInput
}

/**
 * The bar on the Lend card (desktop and mobile), right under the health factor. It shows the health factor on a 0 to 3.00 scale
 * (`hfScale`) in the tier colour, and a red dot at 1.00, a third of the way in: left of the dot is liquidation. No debt shows a
 * full green bar. No labels: the health factor next to it gives the number.
 */
export function LiquidationRiskBar({ value, className, ...props }: LiquidationRiskBarProps) {
  const t = hfTier(value)
  const none = t.tier === "none"
  return (
    <div
      role="meter"
      aria-label="Health factor"
      aria-valuemin={0}
      aria-valuemax={3}
      aria-valuenow={Math.min(3, Math.max(0, parseHf(value) ?? 3))}
      aria-valuetext={none ? "No debt" : `${formatHf(value)}, liquidation at 1.00`}
      className={cn("relative h-2 w-full", className)}
      {...props}
    >
      <div className="h-full w-full overflow-hidden rounded-fu-pill bg-fu-chip">
        <div className="h-full rounded-fu-pill" style={{ width: `${hfScale(value)}%`, background: none ? "var(--hf-safe)" : t.color }} />
      </div>
      <span
        aria-hidden="true"
        className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-fu-round border-[3px] border-solid border-fu-panel bg-fu-down"
        style={{ left: `${HF_SCALE_LIQUIDATION}%` }}
      />
    </div>
  )
}

export interface HealthBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value: HfInput
}

/** The 6px bar: `--chip` track, fill in the tier colour. 1.00 is empty and 3.00 is full. */
export function HealthBar({ value, className, ...props }: HealthBarProps) {
  const t = hfTier(value)
  return (
    <div
      role="presentation"
      className={cn("h-1.5 w-full overflow-hidden rounded-fu-pill bg-fu-chip", className)}
      {...props}
    >
      <div className="h-full rounded-fu-pill" style={{ width: `${hfFill(value)}%`, background: t.color }} />
    </div>
  )
}

export interface HealthFactorProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** The current health factor. null or Infinity means no debt. */
  value: HfInput
  /**
   * `stat`: label over a 28px value and the tier word (desktop Lend card).
   * `row`: one thin row, label left, value and tier word right (mobile Lend card).
   * `meter`: the action form box: header row, bar, the liquidation caption and, with debt, the drop to liquidation.
   * `inline`: value and tier word only.
   */
  variant?: "stat" | "row" | "meter" | "inline"
  /** The value after the action (`meter`): shows `from -> to`, each side in its tier colour. */
  next?: HfInput
  /** Label text. Default "Health factor". */
  label?: string
  /** Hide the tier word (`inline`). */
  hideTier?: boolean
}

/**
 * Health factor with the owner tiers: No debt white, 2.00 and up green "Safe", 1.20 to 1.99
 * yellow "Caution", below 1.20 red "At risk", below 1.00 "Can be liquidated". Tiers come from `lib/hf.ts`.
 */
export function HealthFactor({ value, variant = "stat", next, label = "Health factor", hideTier, className, ...props }: HealthFactorProps) {
  const t = hfTier(value)
  const text = formatHf(value)
  const showTier = t.tier !== "none" && !hideTier

  if (variant === "stat") {
    return (
      <div className={cn("flex flex-col", className)} {...props}>
        <span className="text-fu-13 text-fu-text-2">{label}</span>
        <span className="flex items-baseline gap-2">
          <span className="text-fu-28 font-bold" style={{ color: t.color }}>
            {text}
          </span>
          {showTier && (
            <span className="text-fu-14 font-semibold" style={{ color: t.color }}>
              {t.label}
            </span>
          )}
        </span>
      </div>
    )
  }

  if (variant === "row") {
    return (
      <div className={cn("flex items-center justify-between gap-2 text-fu-14", className)} {...props}>
        <span className="text-fu-text-2">{label}</span>
        <span className="flex items-center gap-2 font-semibold" style={{ color: t.color }}>
          {text}
          {showTier && <span>{t.label}</span>}
        </span>
      </div>
    )
  }

  if (variant === "meter") {
    const hasNext = next !== undefined
    const tn = hfTier(next)
    const shown = hasNext ? next : value
    const drop = liquidationDropText(shown)
    return (
      <div className={cn("flex flex-col gap-2 rounded-fu-block px-4 py-3", className)} {...props}>
        <div className="flex h-6 items-center justify-between text-fu-13">
          <span className="text-fu-text-2">{label}</span>
          <span className="flex items-center gap-1.5 text-fu-16 font-bold">
            {hasNext && (
              <>
                <span style={{ color: t.color }}>{text}</span>
                <IconArrowRight size={14} className="text-fu-text-2" strokeWidth={2} />
              </>
            )}
            <span style={{ color: hasNext ? tn.color : t.color }}>{formatHf(shown)}</span>
          </span>
        </div>
        <HealthBar value={shown} />
        <span className="text-fu-13 text-fu-text-2">Liquidation below 1.00</span>
        {drop && <span className="-mt-2 text-fu-13 text-fu-text-2">{drop}</span>}
      </div>
    )
  }

  return (
    <span className={cn("inline-flex items-baseline gap-2 font-semibold", className)} style={{ color: t.color }} {...(props as React.HTMLAttributes<HTMLSpanElement>)}>
      {text}
      {showTier && <span className="text-fu-14">{t.label}</span>}
    </span>
  )
}
