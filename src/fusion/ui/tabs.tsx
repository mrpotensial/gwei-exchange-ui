import * as React from "react"
import { cn } from "../lib/cn"

export interface TabItem<T extends string = string> {
  value: T
  label: React.ReactNode
  /** Count after the label: grey, weight 500. */
  count?: number | string
  /** A tab that is a link renders `<a role="tab">`. */
  href?: string
  disabled?: boolean
  ariaLabel?: string
  /** The id of the panel this tab controls. */
  controls?: string
}

export interface TabsProps<T extends string = string> {
  items: ReadonlyArray<TabItem<T>>
  value: T
  onValueChange?: (value: T) => void
  "aria-label": string
  /**
   * `pill`: chip fill when selected, hover fill on pointer hover.
   * `underline`: text tabs with a 2px white underline. No board uses it yet.
   */
  variant?: "pill" | "underline"
  /** Height in px: 32 panel tabs, 36 popover tabs, 40 page filter tabs, 44 mobile. */
  size?: 32 | 36 | 40 | 44
  /** Scroll sideways when the tabs overflow (mobile chip rows). Adds the 28px edge mask. */
  scroll?: boolean
  /** Prefix for tab ids: `<prefix>-<value>`. Panels can point aria-labelledby at it. */
  idPrefix?: string
  className?: string
}

const SIZE_CLASS: Record<number, string> = {
  32: "h-8 px-4 text-fu-14",
  36: "h-9 px-4 text-fu-14",
  40: "h-10 px-4 text-fu-14",
  44: "h-11 px-4 text-fu-15",
}

/** Tab list. The caller shows the panel. Arrow keys, Home and End move between tabs. */
export function Tabs<T extends string = string>({
  items,
  value,
  onValueChange,
  variant = "pill",
  size = 32,
  scroll = false,
  idPrefix,
  className,
  ...aria
}: TabsProps<T>) {
  const refs = React.useRef<Array<HTMLElement | null>>([])

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const enabled = items.map((t, i) => (t.disabled ? -1 : i)).filter((i) => i >= 0)
    const pos = enabled.indexOf(index)
    let next = -1
    if (e.key === "ArrowRight") next = enabled[(pos + 1) % enabled.length]
    else if (e.key === "ArrowLeft") next = enabled[(pos - 1 + enabled.length) % enabled.length]
    else if (e.key === "Home") next = enabled[0]
    else if (e.key === "End") next = enabled[enabled.length - 1]
    if (next >= 0) {
      e.preventDefault()
      refs.current[next]?.focus()
      if (!items[next].href) onValueChange?.(items[next].value)
    }
  }

  return (
    <div
      role="tablist"
      aria-label={aria["aria-label"]}
      className={cn(
        "flex w-max items-center gap-1",
        scroll && "fu-no-scrollbar fu-row-mask w-full overflow-x-auto pr-7",
        className
      )}
    >
      {items.map((t, i) => {
        const selected = t.value === value
        const cls = cn(
          "inline-flex flex-none items-center gap-2 whitespace-nowrap border-0 font-semibold",
          variant === "pill"
            ? cn(
                "rounded-fu-pill",
                SIZE_CLASS[size],
                selected ? "bg-fu-chip text-fu-text" : "bg-transparent text-fu-text-2 hover:text-fu-text"
              )
            : cn(
                "rounded-none border-b-2 border-solid px-1 text-fu-14",
                size === 32 ? "h-8" : size === 36 ? "h-9" : size === 40 ? "h-10" : "h-11",
                selected
                  ? "border-fu-text bg-transparent text-fu-text"
                  : "border-transparent bg-transparent text-fu-text-2 hover:text-fu-text"
              ),
          t.disabled && "cursor-default opacity-40"
        )
        const common = {
          ref: (el: HTMLElement | null) => {
            refs.current[i] = el
          },
          role: "tab" as const,
          id: idPrefix ? `${idPrefix}-${t.value}` : undefined,
          "aria-selected": selected,
          "aria-controls": t.controls,
          "aria-label": t.ariaLabel,
          tabIndex: selected ? 0 : -1,
          className: cls,
          onKeyDown: (e: React.KeyboardEvent) => onKeyDown(e, i),
        }
        const content = (
          <>
            {t.label}
            {t.count !== undefined && <span className="font-medium text-fu-text-2">{t.count}</span>}
          </>
        )
        if (t.href && !t.disabled) {
          return (
            <a key={t.value} {...common} ref={common.ref as React.Ref<HTMLAnchorElement>} href={t.href} onClick={() => onValueChange?.(t.value)}>
              {content}
            </a>
          )
        }
        return (
          <button
            key={t.value}
            {...common}
            ref={common.ref as React.Ref<HTMLButtonElement>}
            type="button"
            aria-disabled={t.disabled || undefined}
            onClick={() => !t.disabled && onValueChange?.(t.value)}
          >
            {content}
          </button>
        )
      })}
    </div>
  )
}
