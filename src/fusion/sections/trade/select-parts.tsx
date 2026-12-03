"use client"

/**
 * Shared parts of the pair select and the token select (boards T-PairSelect, TM-Pair, N-Trade-TokenSelect, G-TokenSelect-Mobile):
 * the search pill, the token badge, the star, the status line, the key hints, the sheet header and the list keyboard.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react"

import type { TokenBadge as TokenBadgeKind } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { Badge, IconButton, IconClose, IconSearch, IconStar, SheetClose, Spinner } from "@/fusion/ui"

/** The value after it has not changed for `ms` (search: 300 ms). */
export function useDebouncedValue<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

// ---------------------------------------------------------------------------------------------------------------
// Search pill
// ---------------------------------------------------------------------------------------------------------------
type FieldSize = "popover" | "dialog" | "sheet"

const FIELD: Record<FieldSize, { wrap: string; icon: number; input: string; clear: string; clearIcon: number }> = {
  /** T-PairSelect: h40, padding 0 16, 18px icon, 14px text. */
  popover: { wrap: "h-10 px-4", icon: 18, input: "text-fu-14", clear: "h-8 w-8", clearIcon: 16 },
  /** N-Trade-TokenSelect: h44, padding 0 6 0 16, clear 32. */
  dialog: { wrap: "h-11 pl-4 pr-1.5", icon: 18, input: "text-fu-14", clear: "h-8 w-8", clearIcon: 16 },
  /** TM-Pair and G-TokenSelect-Mobile: h48, 20px icon, 16px text, clear 36. */
  sheet: { wrap: "h-12 pl-4 pr-2", icon: 20, input: "text-[16px] leading-6", clear: "h-9 w-9", clearIcon: 16 },
}

export interface SelectSearchProps {
  value: string
  onValueChange: (value: string) => void
  placeholder: string
  size: FieldSize
  /** Show "Clear search" while the field has text (token select only). */
  clearable?: boolean
  inputRef?: Ref<HTMLInputElement>
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
  /** The id of the list the arrow keys move in. */
  controls?: string
  activeDescendant?: string
  /** Show "Paste" while the field is empty: it fills the field from the clipboard (a token address). */
  paste?: boolean
  className?: string
}

/** The clipboard glyph of "Paste". The kit has no paste icon. */
function PasteGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="8" y="3" width="8" height="4" rx="1" />
      <path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
    </svg>
  )
}

/** Search pill on the chip fill. The placeholder is also the accessible name (the boards do the same). */
export function SelectSearch({ value, onValueChange, placeholder, size, clearable, inputRef, onKeyDown, controls, activeDescendant, paste, className }: SelectSearchProps) {
  const f = FIELD[size]
  return (
    <label className={cn("fu-well flex flex-none items-center gap-2 rounded-fu-pill bg-fu-chip text-fu-text-2", f.wrap, className)}>
      <IconSearch size={f.icon} className="flex-none" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-autocomplete="list"
        aria-controls={controls}
        aria-activedescendant={activeDescendant}
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={onKeyDown}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        data-no-ring=""
        className={cn("h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-text outline-none placeholder:text-fu-text-2", f.input, paste && size === "sheet" && "placeholder:text-[15px]")}
      />
      {paste && value.length === 0 && (
        <button
          type="button"
          aria-label="Paste a token address"
          onClick={() => {
            void navigator.clipboard
              ?.readText()
              .then((t) => t.trim() && onValueChange(t.trim()))
              .catch(() => undefined)
          }}
          className="flex h-9 flex-none cursor-pointer items-center gap-1.5 rounded-fu-pill border-0 bg-fu-hover px-3 text-fu-14 font-bold text-fu-text hover:bg-fu-press"
        >
          <PasteGlyph />
          Paste
        </button>
      )}
      {clearable && value.length > 0 && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onValueChange("")}
          className={cn("flex flex-none cursor-pointer items-center justify-center rounded-fu-pill border-0 bg-fu-hover text-fu-text hover:bg-fu-press", f.clear)}
        >
          <IconClose size={f.clearIcon} />
        </button>
      )}
    </label>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Badge, star, status, key hints
// ---------------------------------------------------------------------------------------------------------------
/**
 * "Verified", "Known" or "Unknown". Desktop rows use the small badge (h20, 12px, 12px shield), mobile rows the kit size
 * (h22, 13px, 14px shield). No badge when the data has none.
 */
export function TokenBadge({ kind, small }: { kind: TokenBadgeKind | null | undefined; small?: boolean }) {
  if (!kind) return null
  return <Badge kind={kind} className={cn("flex-none", small && "h-5 text-fu-12 [&>svg]:h-3 [&>svg]:w-3")} />
}

export interface StarButtonProps {
  on: boolean
  /** "WMON / USDC" */
  pairLabel: string
  onToggle: () => void
  size: 32 | 44
  className?: string
}

/** Watchlist star. It never selects the row it sits in. */
export function StarButton({ on, pairLabel, onToggle, size, className }: StarButtonProps) {
  return (
    <button
      type="button"
      aria-label={on ? `Remove ${pairLabel} from watchlist` : `Add ${pairLabel} to watchlist`}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className={cn(
        "flex flex-none cursor-pointer items-center justify-center rounded-fu-pill border-0 bg-transparent p-0 hover:bg-fu-hover",
        size === 32 ? "h-8 w-8" : "h-11 w-11 text-fu-text",
        size === 32 && (on ? "text-fu-text" : "text-fu-text-2"),
        className
      )}
    >
      <IconStar size={size === 32 ? 18 : 20} filled={on} />
    </button>
  )
}

/** The centred status of an empty list: "Searching" with a spinner, the empty watchlist, no match. */
export function ListStatus({ text, searching, action, className }: { text: string; searching?: boolean; action?: ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center text-fu-text-2", className)}>
      <span className="flex items-center justify-center gap-2">
        {searching && <Spinner size={16} ring="var(--line-strong)" />}
        {text}
      </span>
      {action}
    </div>
  )
}

/** "Up and down to move", "Enter to select", "Esc to close" (desktop only). */
export function KeyHints({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex flex-none items-center justify-center gap-4 text-fu-13 text-fu-text-2", className)}>
      <span>Up and down to move</span>
      <span>Enter to select</span>
      <span>Esc to close</span>
    </div>
  )
}

/** Mobile sheet header (TM-Pair, G-TokenSelect-Mobile): h52, title 20/28/700 at 24px, 44px close 8px from the edge. */
export function SheetHeader({ title }: { title: string }) {
  return (
    <div className="flex h-[52px] flex-none items-center justify-between">
      <h2 aria-hidden="true" className="m-0 text-fu-20 font-bold text-fu-text">
        {title}
      </h2>
      <SheetClose asChild>
        <IconButton aria-label="Close" size={44} tone="chip">
          <IconClose size={20} />
        </IconButton>
      </SheetClose>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// List keyboard
// ---------------------------------------------------------------------------------------------------------------
export interface ListKeys {
  /** -1: no row is active. */
  active: number
  setActive: (i: number) => void
  /** Up and Down move, Enter picks (the first row when none is active and the field has text). */
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
  /** Ref callback for row `i`, so the active row scrolls into view. */
  rowRef: (i: number) => (el: HTMLElement | null) => void
}

export function useListKeys(count: number, onPick: (index: number) => void, resetKey: unknown, pickFirst: boolean): ListKeys {
  const [active, setActiveState] = useState(-1)
  const rows = useRef<Array<HTMLElement | null>>([])
  const activeRef = useRef(active)
  activeRef.current = active

  useEffect(() => setActiveState(-1), [resetKey])
  useEffect(() => {
    if (active >= count) setActiveState(count - 1)
  }, [active, count])

  const setActive = useCallback((i: number) => {
    setActiveState(i)
    rows.current[i]?.scrollIntoView({ block: "nearest" })
  }, [])

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLElement>) => {
      if (count === 0) return
      const cur = activeRef.current
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setActive(cur < 0 ? 0 : Math.min(count - 1, cur + 1))
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setActive(cur <= 0 ? 0 : cur - 1)
      } else if (e.key === "Enter") {
        const target = cur >= 0 ? cur : pickFirst ? 0 : -1
        if (target < 0) return
        e.preventDefault()
        onPick(target)
      }
    },
    [count, onPick, pickFirst, setActive]
  )

  const rowRef = useCallback(
    (i: number) => (el: HTMLElement | null) => {
      rows.current[i] = el
    },
    []
  )

  return { active, setActive, onKeyDown, rowRef }
}
