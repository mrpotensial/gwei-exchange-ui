"use client"

/**
 * Slippage editor (G-Slippage, N-Global-Slippage-Mobile). One order only: the active preset seeds the values, and the user
 * changes them for the order that is open. The editor is controlled: the ticket keeps `value` and `maxImpact` and gets every
 * change through `onChange`. Both values are basis points (50 = 0.5%, 500 = 5%).
 *
 *   header           "Slippage", "Applies to this order only", "Reset" (back to 0.5% and 5%)
 *   tolerance        "0.1%", "0.5%", "1%" and the "Custom" field (percent)
 *   warning          above 5% slippage: "High slippage" on a grey card (white text, never red)
 *   max price impact blocks the order on an impact the route measured, warns on an estimate (percent)
 *
 * `layout="desktop"` is the 360px popover content. `layout="mobile"` is the sheet content: bigger targets and the same
 * order. `headerEnd` holds the sheet's close button.
 */
import { useState, type ReactNode } from "react"

import { DEFAULT_MAX_PRICE_IMPACT_BPS, DEFAULT_SLIPPAGE_BPS, SLIPPAGE_PRESETS_BPS, SLIPPAGE_WARN_BPS } from "@/fusion/lib/constants"
import { cn } from "@/fusion/lib/cn"
import { sanitizeAmountInput } from "@/fusion/lib/format"
import { DraftField, FieldError, FieldLabel, INVALID_RING, useFieldId } from "./fields"
import { bpsToPercentText } from "./presets"

export interface SlippageEditorProps {
  /** Slippage tolerance in basis points (50 = 0.5%). */
  value: number
  /** Max price impact in basis points (500 = 5%). */
  maxImpact: number
  onChange: (value: { slippageBps: number; maxImpactBps: number }) => void
  layout: "desktop" | "mobile"
  /** Ring the "Max price impact" field (the editor opened from "Adjust" in the price impact row). */
  focusImpact?: boolean
  /** Sits after "Reset" in the header: the close button of the mobile sheet. */
  headerEnd?: ReactNode
  /**
   * Draw the title with the frame's own title component (`FrameTitle` or `SheetTitle`), so the dialog or sheet is named by it.
   * It gets the class names of the heading.
   */
  renderTitle?: (className: string) => ReactNode
}

/** Percent text to basis points. Slippage: above 0 and up to 50%. Max price impact: above 0 and up to 100%. */
function toBps(text: string, maxPercent: number): number | null {
  if (!/^\d+(\.\d+)?$/.test(text)) return null
  const bps = Math.round(Number(text) * 100)
  return bps >= 1 && bps <= maxPercent * 100 ? bps : null
}

function filterPercent(text: string): string {
  const clean = sanitizeAmountInput(text, 2)
  return /\.$/.test(text.replace(/,/g, ".")) && !clean.includes(".") ? `${clean}.` : clean
}

/** Mobile: the chips look 40px tall inside the 48px track. A pseudo-element grows the hit area to 44px (touch rule). */
const HIT_44 = "relative before:absolute before:inset-x-0 before:-inset-y-0.5 before:content-['']"

function WarnIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="M10.3 4.2L2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z" />
      <path d="M12 9.5v4M12 16.8h.01" />
    </svg>
  )
}

export function SlippageEditor({ value, maxImpact, onChange, layout, focusImpact = false, headerEnd, renderTitle }: SlippageEditorProps) {
  const mobile = layout === "mobile"
  const tolId = useFieldId("slip-tolerance")
  const customId = useFieldId("slip-custom")
  const impactId = useFieldId("slip-impact")
  const isPreset = (SLIPPAGE_PRESETS_BPS as readonly number[]).includes(value)
  // The user typed in "Custom", or the value is not one of the chips: no chip is selected and "Custom" shows the value.
  const [typed, setTyped] = useState(false)
  const custom = typed || !isPreset
  const [customDraft, setCustomDraft] = useState<string | null>(null)
  const warn = value > SLIPPAGE_WARN_BPS
  // The typed custom text is not a usable slippage (0, or above 50%): a red ring and a line. The last valid value stays in force.
  const customBad = customDraft !== null && customDraft !== "" && toBps(customDraft, 50) === null

  const emit = (patch: Partial<{ slippageBps: number; maxImpactBps: number }>) => onChange({ slippageBps: value, maxImpactBps: maxImpact, ...patch })

  return (
    <div className={cn("flex min-w-0 flex-col", mobile ? "gap-5" : "gap-4")}>
      <div className={cn("flex flex-none items-start", mobile ? "gap-2" : "h-11 justify-between")}>
        <div className={cn("flex min-w-0 flex-1 flex-col", mobile ? "gap-0.5" : "gap-1")}>
          {renderTitle ? (
            renderTitle(cn("m-0 font-bold", mobile ? "text-fu-20" : "text-fu-18"))
          ) : (
            <span className={cn("font-bold", mobile ? "text-fu-20" : "text-fu-18 leading-6")}>Slippage</span>
          )}
          <p className={cn("m-0 text-fu-text-2", mobile ? "text-fu-15 leading-5" : "text-fu-13 leading-4")}>Applies to this order only</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setTyped(false)
            setCustomDraft(null)
            emit({ slippageBps: DEFAULT_SLIPPAGE_BPS, maxImpactBps: DEFAULT_MAX_PRICE_IMPACT_BPS })
          }}
          className={cn("flex-none cursor-pointer rounded-fu-pill border-0 bg-fu-chip font-semibold text-fu-text hover:bg-fu-hover", mobile ? "h-11 px-4 text-fu-15" : "h-8 px-3 text-fu-13")}
        >
          Reset
        </button>
        {headerEnd}
      </div>

      <div className="flex flex-none flex-col gap-2">
        <FieldLabel id={tolId} className={mobile ? "text-fu-14" : undefined}>
          Slippage tolerance
        </FieldLabel>
        <div role="group" aria-labelledby={tolId} className={cn("box-border flex gap-1 rounded-fu-pill bg-fu-chip p-1", mobile ? "h-12" : "h-11")}>
          {SLIPPAGE_PRESETS_BPS.map((bps) => {
            const on = !custom && value === bps
            return (
              <button
                key={bps}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setTyped(false)
                  setCustomDraft(null)
                  emit({ slippageBps: bps })
                }}
                className={cn(
                  "min-w-0 flex-1 cursor-pointer rounded-fu-pill border-0 font-semibold",
                  mobile ? cn("h-10 text-fu-15", HIT_44) : "h-9 text-fu-14",
                  on ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-hover hover:text-fu-text"
                )}
              >
                {bpsToPercentText(bps)}%
              </button>
            )
          })}
          <label
            htmlFor={customId}
            style={customBad ? { boxShadow: INVALID_RING } : undefined}
            className={cn(
              "box-border flex flex-none cursor-text items-center gap-1 rounded-fu-pill pl-3 pr-4",
              mobile ? cn("h-10 w-[124px]", HIT_44) : "h-9 w-[108px]",
              custom ? "bg-fu-hover shadow-fu-ring-well" : "bg-transparent focus-within:bg-fu-hover"
            )}
          >
            <span className={cn("font-medium text-fu-text-2", mobile ? "text-fu-14" : "text-fu-13")}>Custom</span>
            <input
              id={customId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              data-no-ring=""
              aria-label="Custom slippage, percent"
              aria-invalid={customBad || undefined}
              aria-describedby={customBad ? `${customId}-error` : undefined}
              value={customDraft ?? (custom ? bpsToPercentText(value) : "")}
              onChange={(e) => {
                const text = filterPercent(e.target.value)
                setTyped(true)
                setCustomDraft(text)
                const bps = toBps(text, 50)
                if (bps !== null) emit({ slippageBps: bps })
              }}
              onBlur={() => {
                setCustomDraft(null)
                if (isPreset) setTyped(false)
              }}
              className={cn("m-0 w-full min-w-0 flex-1 border-0 bg-transparent p-0 text-right font-bold text-fu-text outline-none", mobile ? "h-8 text-fu-16" : "h-7 text-fu-14")}
            />
            <span className={cn("font-bold", mobile ? "text-fu-15" : "text-fu-14", custom ? "text-fu-text" : "text-fu-text-2")}>%</span>
          </label>
        </div>
        {customBad && <FieldError id={`${customId}-error`}>Enter 0.01 to 50.</FieldError>}
      </div>

      {warn && (
        <div role="alert" className={cn("box-border flex flex-none items-start gap-3 rounded-fu-block", mobile ? "py-3 pl-3 pr-4" : "p-3")}>
          <WarnIcon />
          <div className="flex min-w-0 flex-col">
            <span className={cn("font-bold leading-5", mobile ? "text-fu-15" : "text-fu-14")}>High slippage</span>
            <span className={cn("text-fu-text-2", mobile ? "text-fu-14" : "text-fu-13", "leading-5")}>Above 5%, others can profit by front-running your trade. Try 1% or less.</span>
          </div>
        </div>
      )}

      <div className="flex flex-none flex-col gap-2">
        <FieldLabel htmlFor={impactId} className={cn(mobile && "text-fu-14", focusImpact && "text-fu-text")}>
          Max price impact
        </FieldLabel>
        <DraftField
          id={impactId}
          unit="%"
          unitTone="muted"
          errorText="Enter 0.01 to 100."
          height={mobile ? 56 : 48}
          size={mobile ? 17 : 16}
          ring={focusImpact}
          value={bpsToPercentText(maxImpact)}
          filter={filterPercent}
          onCommit={(text) => {
            const bps = toBps(text, 100)
            if (bps === null) return false
            if (bps !== maxImpact) emit({ maxImpactBps: bps })
            return true
          }}
        />
      </div>
    </div>
  )
}
