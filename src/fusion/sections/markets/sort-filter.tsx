"use client"

/**
 * Sort and filter: the dialog (desktop) and the sheet (mobile). One body, two shells. Boards: N-Markets-SortFilter and -Mobile.
 * Every change applies to the list at once and writes the URL (`replace`, so the history stays short). "Show N tokens" only closes it.
 * Mobile has no Columns group. Security has no data: its chips are off and a note says so.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog"

import { cn } from "@/fusion/lib/cn"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { Button, IconButton, IconClose, Sheet, layerClass } from "@/fusion/ui"

import { COLUMNS, DIR_LABELS, FILTER_GROUPS, SORT_LABELS, SORT_OPTIONS, type ColumnKey } from "./helpers"
import { dirsFor, type SortDir } from "./params"
import type { MarketsUi } from "./types"

const CHECK = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

function Chip({
  label,
  on,
  onClick,
  disabled,
  mobile,
}: {
  label: string
  on: boolean
  onClick?: () => void
  disabled?: boolean
  mobile: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex flex-none items-center whitespace-nowrap rounded-fu-pill border-0",
        mobile ? "h-11 gap-1 px-3 text-fu-14" : "h-8 gap-1.5 px-3 text-fu-13",
        on ? "bg-fu-hover font-bold text-fu-text" : "bg-fu-chip font-semibold text-fu-text-2 hover:bg-fu-hover",
        disabled && "cursor-not-allowed hover:bg-fu-chip"
      )}
    >
      {on && CHECK}
      {label}
    </button>
  )
}

function SectionTitle({ children, mobile }: { children: string; mobile: boolean }) {
  return <span className={cn("font-bold leading-5 text-fu-text", mobile ? "text-fu-15" : "text-fu-14")}>{children}</span>
}

export function SortFilterBody({ ui, layout, onClose }: { ui: MarketsUi; layout: "desktop" | "mobile"; onClose: () => void }) {
  const { params, view } = ui
  const mobile = layout === "mobile"
  const n = view.total ?? 0
  const noMatch = view.state === "empty" && view.rows.length === 0
  const dirs = dirsFor(params.sort)

  const setSort = (sort: (typeof SORT_OPTIONS)[number]) => ui.update({ sort }, "replace")
  const setDir = (dir: SortDir) => ui.update({ dir }, "replace")
  const filterValue = (key: string): string => (key === "mcap" ? params.filters.mcap : key === "liq" ? params.filters.liq : key === "chg" ? params.filters.chg : "all")

  const scrollBody = (
    <div className={cn("flex flex-col", mobile ? "gap-5" : "gap-5")}>
      <div role="group" aria-labelledby="sf-sort" className="flex flex-col gap-2">
        <span id="sf-sort" className={cn("font-bold leading-5 text-fu-text", mobile ? "text-fu-15" : "text-fu-14")}>
          Sort by
        </span>
        <div className="flex flex-wrap gap-2">
          {SORT_OPTIONS.map((s) => (
            <Chip key={s} label={SORT_LABELS[s]} on={params.sort === s} onClick={() => setSort(s)} mobile={mobile} />
          ))}
        </div>
        <div
          role="group"
          aria-label="Sort direction"
          className={cn("flex rounded-fu-pill bg-fu-chip", mobile ? "h-11" : "h-10 gap-1 p-1")}
        >
          {dirs.map((d) => {
            const on = params.dir === d
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => setDir(d)}
                className={cn(
                  "flex-1 rounded-fu-pill border-0 font-semibold",
                  mobile ? "h-11 text-fu-15" : "h-8 text-fu-13",
                  on ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:text-fu-text"
                )}
              >
                {DIR_LABELS[params.sort][d]}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <SectionTitle mobile={mobile}>Filters</SectionTitle>
        {FILTER_GROUPS.map((g) => (
          <div key={g.key} role="group" aria-label={g.label} className="flex flex-col gap-1.5">
            <div className="flex h-5 items-center justify-between text-fu-13 text-fu-text-2">
              <span>{g.label}</span>
              <span>{g.note}</span>
            </div>
            <div className={cn("flex flex-wrap gap-2", g.disabled && "opacity-50")}>
              {g.options.map((o) => (
                <Chip
                  key={o.value}
                  label={o.label}
                  on={g.disabled ? o.value === "all" : filterValue(g.key) === o.value}
                  disabled={g.disabled}
                  mobile={mobile}
                  onClick={g.disabled ? undefined : () => ui.update({ filters: { ...params.filters, [g.key]: o.value } }, "replace")}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {!mobile && (
        <div role="group" aria-labelledby="sf-cols" className="flex flex-col gap-2">
          <div className="flex h-5 items-center justify-between">
            <span id="sf-cols" className="text-fu-14 font-bold text-fu-text">
              Columns
            </span>
            <span className="text-fu-13 text-fu-text-2">Token is always shown</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {COLUMNS.map((c) => (
              <Chip key={c.key} label={c.label} on={ui.columns.has(c.key as ColumnKey)} onClick={() => ui.toggleColumn(c.key)} mobile={false} />
            ))}
          </div>
        </div>
      )}
    </div>
  )

  const footer = (
    <div className="flex flex-col gap-2">
      {noMatch && (
        <p role="status" className={cn("m-0 font-semibold text-fu-text", mobile ? "text-center text-fu-15" : "mb-[13px] text-fu-14")}>
          No tokens match these filters
        </p>
      )}
      <div className={cn("flex items-center", mobile ? "gap-2" : "justify-between gap-4")}>
        <Button variant="secondary" size={mobile ? "2xl" : "md"} className={cn("text-fu-text", mobile ? "px-5 font-bold" : "px-4")} onClick={() => ui.clearSortFilter("replace")}>
          Clear all
        </Button>
        <Button
          variant="primary"
          size={mobile ? "2xl" : "xl"}
          className={cn(mobile ? "flex-1 text-fu-17 font-extrabold" : "px-7")}
          disabled={noMatch}
          onClick={onClose}
        >
          {noMatch ? "Show 0 tokens" : view.total === null ? "Show tokens" : `Show ${n} ${n === 1 ? "token" : "tokens"}`}
        </Button>
      </div>
    </div>
  )

  if (mobile) {
    return (
      <>
        <div className="fu-no-scrollbar -mx-4 min-h-0 flex-1 overflow-y-auto px-4 pb-3 pt-1">{scrollBody}</div>
        <div className="-mx-4 flex-none px-4 pb-0 pt-3 shadow-[0_-1px_0_var(--line)]">{footer}</div>
      </>
    )
  }
  return (
    <>
      {scrollBody}
      {footer}
    </>
  )
}

/** The dialog (desktop) or the sheet (mobile). */
export function SortFilterOverlay({ ui }: { ui: MarketsUi }) {
  const desktop = useIsDesktop()
  const onOpenChange = (open: boolean) => ui.setSortOpen(open)
  const close = () => ui.setSortOpen(false)

  if (!desktop) {
    return (
      <Sheet
        open={ui.sortOpen}
        onOpenChange={onOpenChange}
        title="Sort and filter"
        tall
        className="h-[calc(100dvh-36px)] max-h-none"
      >
        <SortFilterBody ui={ui} layout="mobile" onClose={close} />
      </Sheet>
    )
  }
  return (
    <DialogPrimitive.Root open={ui.sortOpen} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn(layerClass, "fu-overlay fixed inset-0 z-fu-top bg-fu-scrim-dialog")} />
        <div className={cn(layerClass, "pointer-events-none fixed inset-0 z-fu-top-2 flex items-center justify-center p-4")}>
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fu-dialog pointer-events-auto flex max-h-full w-[660px] max-w-full flex-col gap-5 overflow-y-auto rounded-fu-panel bg-fu-panel p-6 text-fu-text shadow-fu-dialog"
          >
            <div className="flex h-10 flex-none items-center justify-between gap-2">
              <DialogPrimitive.Title className="m-0 text-fu-20 font-bold text-fu-text">Sort and filter</DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <IconButton aria-label="Close" size={40} tone="chip">
                  <IconClose size={20} />
                </IconButton>
              </DialogPrimitive.Close>
            </div>
            <SortFilterBody ui={ui} layout="desktop" onClose={close} />
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
