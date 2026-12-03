"use client"

/**
 * Trading presets editor (G-Presets, N-Global-Presets-Open, and the "Trading presets" section of Settings).
 *
 * Three presets, shown as "Preset 1", "Preset 2" and "Preset 3": slippage, bribe, priority, "Auto fee" and the two fee rows. While
 * `FEE_FIELDS_WIRED` is false only slippage shows. There is no Save button: every valid change saves at once through the
 * `settings` service. The stored `name` field stays, but no screen shows or edits it. "Set active", next to the slippage field,
 * makes the open preset the active one.
 *
 * `layout` only changes the priority group: one row of 10 on desktop and in the dialog, two rows of 5 on mobile (44px targets).
 * The caller draws the heading in Settings or in the dialog (`PresetsOverlay`).
 */
import { useEffect, useState } from "react"

import { useSetActivePreset, useUpdatePreset, usePresets } from "@/fusion/data"
import type { PresetIndex, TradingPreset } from "@/fusion/data/contracts"
import { cn } from "@/fusion/lib/cn"
import { MISSING, sanitizeAmountInput } from "@/fusion/lib/format"
import { usePresetFees } from "@/fusion/state/presetFees"
import { ErrorState, IconCheck, Skeleton, SkeletonGroup } from "@/fusion/ui"
import { DraftField, FieldLabel, Toggle, useFieldId } from "./fields"

const TABS: readonly PresetIndex[] = [0, 1, 2]
const PRIORITIES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const

/**
 * No order reads bribe, priority, "Auto fee" or the fee rows yet (the ticket reads only slippage), so the editor hides them. The
 * stored fields stay. Flip this when the order path reads them.
 */
const FEE_FIELDS_WIRED = false

/** Basis points as the text of a percent field: 50 gives "0.5", 100 gives "1". */
export function bpsToPercentText(bps: number): string {
  return String(Number((bps / 100).toFixed(2)))
}

/** A percent text as basis points, or null when it is not a usable slippage (above 0 and up to 50%). */
export function percentTextToBps(text: string): number | null {
  if (!/^\d+(\.\d+)?$/.test(text)) return null
  const bps = Math.round(Number(text) * 100)
  return bps >= 1 && bps <= 5000 ? bps : null
}

function filterDecimal(text: string): string {
  const clean = sanitizeAmountInput(text, 18)
  // keep a trailing dot while the user types "0."
  return /\.$/.test(text.replace(/,/g, ".")) && !clean.includes(".") ? `${clean}.` : clean
}

const TAB_CLASS = "h-9 min-w-0 flex-1 cursor-pointer rounded-fu-pill border-0 text-fu-14 font-semibold"

export function PresetsEditor({ layout, initialTab }: { layout: "desktop" | "mobile"; initialTab?: PresetIndex }) {
  const presets = usePresets()
  const update = useUpdatePreset()
  const setActive = useSetActivePreset()
  const fees = usePresetFees((s) => s.fees)
  const setFees = usePresetFees((s) => s.set)
  const hydrate = usePresetFees((s) => s.hydrate)
  const [tab, setTab] = useState<PresetIndex | null>(initialTab ?? null)
  const slipId = useFieldId("preset-slippage")
  const bribeId = useFieldId("preset-bribe")
  const prioId = useFieldId("preset-priority")
  const autoId = useFieldId("preset-auto")
  const recId = useFieldId("preset-recommended")
  const maxId = useFieldId("preset-max")

  useEffect(() => hydrate(), [hydrate])

  const state = presets.data
  if (!state && presets.isError) {
    return (
      <ErrorState
        title="Couldn’t load your presets."
        action={
          <button type="button" onClick={() => void presets.refetch()} className="h-10 cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-5 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
            Try again
          </button>
        }
      />
    )
  }
  if (!state) {
    return (
      <SkeletonGroup label="Loading presets" className="flex flex-col gap-4">
        <Skeleton h={44} style={{ width: "100%" }} />
        <Skeleton h={72} style={{ width: "100%", borderRadius: 14 }} />
        <Skeleton h={72} style={{ width: "100%", borderRadius: 14 }} />
        <Skeleton h={44} style={{ width: "100%" }} />
      </SkeletonGroup>
    )
  }

  const index: PresetIndex = tab ?? state.activeIndex
  const cur: TradingPreset = state.presets[index]
  const isActive = state.activeIndex === index
  const manual = fees[index]
  const save = (patch: Partial<TradingPreset>) => update.mutate({ index, patch })

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Preset" className="box-border flex h-11 flex-none gap-1 rounded-fu-pill bg-fu-chip p-1">
        {TABS.map((i) => {
          const selected = i === index
          return (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(i)}
              onKeyDown={(e) => {
                const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
                if (!d) return
                e.preventDefault()
                const next = TABS[(i + d + TABS.length) % TABS.length]
                setTab(next)
                ;(e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus()
              }}
              className={cn(TAB_CLASS, selected ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-hover hover:text-fu-text")}
            >
              Preset {i + 1}
            </button>
          )
        })}
      </div>

      <div className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <FieldLabel htmlFor={slipId}>Slippage</FieldLabel>
          <DraftField
            key={`slip-${index}`}
            id={slipId}
            unit="%"
            errorText="Enter 0.01 to 50."
            value={bpsToPercentText(cur.slippageBps)}
            filter={filterDecimal}
            onCommit={(text) => {
              const bps = percentTextToBps(text)
              if (bps === null) return false
              if (bps !== cur.slippageBps) save({ slippageBps: bps })
              return true
            }}
          />
        </div>
        {FEE_FIELDS_WIRED && (
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <FieldLabel htmlFor={bribeId}>Bribe</FieldLabel>
            <DraftField
              key={`bribe-${index}`}
              id={bribeId}
              unit="MON"
              errorText="Enter a number."
              value={cur.bribe}
              filter={filterDecimal}
              onCommit={(text) => {
                if (!/^\d+(\.\d+)?$/.test(text)) return false
                if (text !== cur.bribe) save({ bribe: text })
                return true
              }}
            />
          </div>
        )}
        {isActive ? (
          <span className="box-border flex h-12 flex-none items-center gap-2 rounded-fu-pill bg-fu-chip pl-3 pr-4 text-fu-14 font-semibold text-fu-text">
            <IconCheck size={18} strokeWidth={1.75} />
            Active
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setActive.mutate(index)}
            className="h-12 flex-none cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-5 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover"
          >
            Set active
          </button>
        )}
      </div>

      {FEE_FIELDS_WIRED && (
        <>
          <div className="flex flex-col gap-2">
            <FieldLabel id={prioId}>Priority</FieldLabel>
            <div
              role="group"
              aria-labelledby={prioId}
              className={cn(
                "box-border grid gap-1 bg-fu-chip p-1",
                layout === "desktop" ? "h-11 grid-cols-10 rounded-fu-pill" : "grid-cols-5 rounded-[24px]"
              )}
            >
              {PRIORITIES.map((n) => {
                const on = n === cur.priority
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Priority ${n}`}
                    onClick={() => save({ priority: n })}
                    className={cn(
                      "min-w-0 cursor-pointer rounded-fu-pill border-0 p-0 text-fu-14 font-semibold",
                      layout === "desktop" ? "h-9" : "h-11",
                      on ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-hover hover:text-fu-text"
                    )}
                  >
                    {n}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="box-border flex flex-col gap-3 rounded-fu-block p-4">
            <div className="flex h-10 items-center justify-between gap-4">
              <div className="flex min-w-0 flex-col">
                <span id={autoId} className="text-fu-14 font-semibold leading-5">
                  Auto fee
                </span>
                <span className="text-fu-13 leading-5 text-fu-text-2">Sets the network fee for each trade</span>
              </div>
              <Toggle checked={cur.autoFee} onCheckedChange={(autoFee) => save({ autoFee })} aria-labelledby={autoId} />
            </div>
            {cur.autoFee ? (
              <div className="flex gap-4">
                <ReadonlyFee label="Recommended fee" value={cur.recommendedFee} />
                <ReadonlyFee label="Max fee" value={cur.maxFee} />
              </div>
            ) : (
              <div className="flex gap-4">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <FieldLabel htmlFor={recId}>Recommended fee</FieldLabel>
                  <DraftField
                    key={`rec-${index}`}
                    id={recId}
                    unit="MON"
                    placeholder="0.0000"
                    errorText="Enter a number."
                    value={manual.recommended}
                    filter={filterDecimal}
                    onCommit={(text) => {
                      if (text !== "" && !/^\d+(\.\d+)?$/.test(text)) return false
                      setFees(index, { recommended: text })
                      return true
                    }}
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <FieldLabel htmlFor={maxId}>Max fee</FieldLabel>
                  <DraftField
                    key={`max-${index}`}
                    id={maxId}
                    unit="MON"
                    placeholder="0.0000"
                    errorText="Enter a number."
                    value={manual.max}
                    filter={filterDecimal}
                    onCommit={(text) => {
                      if (text !== "" && !/^\d+(\.\d+)?$/.test(text)) return false
                      setFees(index, { max: text })
                      return true
                    }}
                  />
                </div>
              </div>
            )}
            {!cur.autoFee && <p className="m-0 text-fu-13 leading-[18px] text-fu-text-2">Manual fees are kept on this device. Trades do not use them yet.</p>}
          </div>
        </>
      )}
    </div>
  )
}

/** The read-only fee row while "Auto fee" is on. `null` (no gas estimate) shows the dash. */
function ReadonlyFee({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <span className="text-fu-13 leading-5 text-fu-text-2">{label}</span>
      <div className="box-border flex h-12 items-center justify-between gap-2 rounded-fu-block bg-fu-chip px-4 text-fu-16 font-bold text-fu-text-2">
        <span>{value ?? MISSING}</span>
        <span className="text-fu-14 font-semibold">MON</span>
      </div>
    </div>
  )
}
