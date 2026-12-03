"use client"

import * as React from "react"
import { cn } from "../lib/cn"
import { sanitizeAmountInput, splitDim } from "../lib/format"
import { IconWallet } from "./icons"

export type AmountShortcutKey = "25" | "50" | "75" | "max" | "half"

const SHORTCUTS: Record<"percent" | "half-max", Array<{ key: AmountShortcutKey; label: string }>> = {
  percent: [
    { key: "25", label: "25%" },
    { key: "50", label: "50%" },
    { key: "75", label: "75%" },
    { key: "max", label: "Max" },
  ],
  "half-max": [
    { key: "half", label: "Half" },
    { key: "max", label: "Max" },
  ],
}

export type AmountFieldSize = "auto" | "sm" | "lg" | "compact"

export interface AmountFieldProps {
  /** Decimal string. The field stores text, never a float. */
  value: string
  onValueChange: (value: string) => void
  /** Well label: "You pay". */
  label: React.ReactNode
  id?: string
  /** Most decimals the token allows. Extra digits are cut on type and paste. Default 18. */
  maxDecimals?: number
  placeholder?: string
  /**
   * Balance line slot, at the right of the label row. A string shows "<icon> text" as a button;
   * pass a node for a custom line (mobile shows "Balance: 2,480.00 MON").
   */
  balance?: React.ReactNode
  /** Click on the balance button: set the amount to the full balance. */
  onBalanceClick?: () => void
  /** Accessible name of the balance button: "Use full balance, 312.40 USDC". */
  balanceLabel?: string
  /** Token chip slot, at the right of the input (a TokenChip). */
  token?: React.ReactNode
  /** Shortcut chips under the input: 25/50/75/Max or Half/Max (mobile Pro). Default none. */
  shortcuts?: "percent" | "half-max" | "none"
  onShortcut?: (key: AmountShortcutKey) => void
  /** The chip that matches the current amount (Lend): aria-pressed and the hover fill. */
  activeShortcut?: AmountShortcutKey | null
  /** Line under the input: USD value, variable rate. */
  footer?: React.ReactNode
  /**
   * `sm` desktop well (r14, raised), `lg` mobile card (r20, panel), `compact` mobile Pro row (h64),
   * `auto` is `lg` below 1024px and `sm` from 1024px.
   */
  size?: AmountFieldSize
  /** Quote locked: the field and chips ignore input. */
  locked?: boolean
  disabled?: boolean
  invalid?: boolean
  /** Message id for `aria-describedby`. */
  describedBy?: string
  className?: string
  inputRef?: React.Ref<HTMLInputElement>
  onFocus?: React.FocusEventHandler<HTMLInputElement>
  onBlur?: React.FocusEventHandler<HTMLInputElement>
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>
}

const ROOT: Record<AmountFieldSize, string> = {
  sm: "flex flex-col gap-1 rounded-fu-block bg-fu-chip px-4 pb-4 pt-2",
  lg: "flex flex-col gap-2 rounded-fu-panel bg-fu-chip px-4 pb-6 pt-4",
  auto: "flex flex-col gap-2 rounded-fu-panel bg-fu-chip px-4 pb-6 pt-4 lg:gap-1 lg:rounded-fu-block lg:pb-4 lg:pt-2",
  compact: "flex h-16 items-center justify-between gap-2 rounded-fu-block bg-fu-chip pl-4 pr-2.5",
}
const LABEL_ROW: Record<AmountFieldSize, string> = {
  sm: "h-6 text-fu-13",
  lg: "h-5 text-fu-14",
  auto: "h-5 text-fu-14 lg:h-6 lg:text-fu-13",
  compact: "h-4 text-fu-13",
}
const INPUT_ROW: Record<AmountFieldSize, string> = {
  sm: "h-10",
  lg: "h-14",
  auto: "h-14 lg:h-10",
  compact: "",
}
const INPUT: Record<AmountFieldSize, string> = {
  sm: "h-10 text-fu-24",
  lg: "h-14 text-fu-36",
  auto: "h-14 text-fu-36 lg:h-10 lg:text-fu-24",
  compact: "h-7 text-fu-24",
}
const CHIP: Record<AmountFieldSize, string> = {
  sm: "h-7 text-fu-13",
  lg: "h-11 text-fu-15",
  auto: "h-11 text-fu-15 lg:h-7 lg:text-fu-13",
  compact: "h-11 px-3 text-fu-13",
}
const CHIPS_ROW: Record<AmountFieldSize, string> = {
  sm: "gap-2",
  lg: "mt-1 gap-2",
  auto: "mt-1 gap-2 lg:mt-0",
  compact: "gap-1",
}

/**
 * Amount well (DESIGN-SYSTEM 3.5 and 3.15): label row with the balance button, an amount input
 * with a token chip, shortcut chips and a footer. The input is `inputmode="decimal"`, cleans typed
 * and pasted text and cuts decimals past `maxDecimals`. The well shows the white inset focus ring.
 * Controls inside the well use `bg-fu-hover` and `hover:bg-fu-press`.
 */
export function AmountField({
  value,
  onValueChange,
  label,
  id,
  maxDecimals = 18,
  placeholder = "0",
  balance,
  onBalanceClick,
  balanceLabel,
  token,
  shortcuts = "none",
  onShortcut,
  activeShortcut,
  footer,
  size = "auto",
  locked = false,
  disabled = false,
  invalid = false,
  describedBy,
  className,
  inputRef,
  onFocus,
  onBlur,
  onKeyDown,
}: AmountFieldProps) {
  const autoId = React.useId()
  const inputId = id ?? autoId
  const inactive = locked || disabled
  const compact = size === "compact"

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (inactive) return
    onValueChange(sanitizeAmountInput(e.target.value, maxDecimals))
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (inactive) return
    const text = e.clipboardData.getData("text")
    if (!text) return
    e.preventDefault()
    const el = e.currentTarget
    const start = el.selectionStart ?? el.value.length
    const end = el.selectionEnd ?? el.value.length
    const pasted = sanitizeAmountInput(text, maxDecimals)
    onValueChange(sanitizeAmountInput(el.value.slice(0, start) + pasted + el.value.slice(end), maxDecimals))
  }

  const balanceNode =
    balance === undefined || balance === null ? null : typeof balance === "string" && onBalanceClick ? (
      <button
        type="button"
        aria-label={balanceLabel}
        onClick={onBalanceClick}
        disabled={inactive}
        className="-mr-2 flex h-6 items-center gap-1 rounded-fu-pill border-0 bg-transparent px-2 text-fu-13 font-medium text-fu-text-2 hover:bg-fu-hover hover:text-fu-text"
      >
        <IconWallet size={14} />
        {balance}
      </button>
    ) : (
      <span className="text-fu-text-2">{balance}</span>
    )

  const chips =
    shortcuts !== "none" ? (
      <div role="group" aria-label="Amount shortcuts" className={cn("flex", compact ? "flex-none" : "w-full", CHIPS_ROW[size])}>
        {SHORTCUTS[shortcuts].map((s) => (
          <button
            key={s.key}
            type="button"
            disabled={inactive}
            aria-pressed={activeShortcut === undefined ? undefined : activeShortcut === s.key}
            onClick={() => onShortcut?.(s.key)}
            className={cn(
              "rounded-fu-pill border-0 font-semibold text-fu-text hover:bg-fu-hover disabled:opacity-40",
              compact ? "flex-none" : "flex-1",
              activeShortcut === s.key ? "bg-fu-press" : "bg-fu-hover hover:bg-fu-press",
              CHIP[size]
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
    ) : null

  const input = (
    <input
      ref={inputRef}
      id={inputId}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      enterKeyHint="done"
      data-no-ring=""
      placeholder={placeholder}
      value={value}
      readOnly={inactive}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={handleChange}
      onPaste={handlePaste}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      className={cn(
        "min-w-0 flex-1 border-0 bg-transparent p-0 font-bold tabular-nums text-fu-text outline-none placeholder:text-fu-text-2",
        INPUT[size]
      )}
    />
  )

  if (compact) {
    return (
      <div className={cn("fu-well", ROOT.compact, className)}>
        <div className="flex min-w-0 flex-1 flex-col">
          <label htmlFor={inputId} className={cn("font-normal text-fu-text-2", LABEL_ROW.compact)}>
            {label}
          </label>
          {input}
        </div>
        <div className="flex flex-none items-center gap-1">
          {chips}
          {token}
        </div>
      </div>
    )
  }

  return (
    <div className={cn("fu-well", ROOT[size], className)}>
      <div className={cn("flex items-center justify-between", LABEL_ROW[size])}>
        <label htmlFor={inputId} className="text-fu-text-2">
          {label}
        </label>
        {balanceNode}
      </div>
      <div className={cn("flex items-center gap-2", INPUT_ROW[size])}>
        {input}
        {token}
      </div>
      {footer}
      {chips}
    </div>
  )
}

// Receive field ----------------------------------------------------------------------------------

export interface AmountOutputProps {
  label: React.ReactNode
  /** Formatted estimate, for example "2,903.70". Empty shows the placeholder. */
  value: string
  /** What the screen reader says: "You receive estimate". */
  "aria-label": string
  /** Dimmed tail: 3 characters (".70") on swap amounts. */
  dim?: number | "decimals" | "none"
  placeholder?: string
  token?: React.ReactNode
  balance?: React.ReactNode
  size?: AmountFieldSize
  className?: string
}

const OUT_ROOT: Record<AmountFieldSize, string> = {
  sm: "flex flex-col rounded-fu-block bg-fu-chip px-4 pb-3 pt-2",
  lg: "flex flex-col gap-2 rounded-fu-panel bg-fu-chip px-4 pb-4 pt-6",
  auto: "flex flex-col gap-2 rounded-fu-panel bg-fu-chip px-4 pb-4 pt-6 lg:gap-0 lg:rounded-fu-block lg:pb-3 lg:pt-2",
  compact: ROOT.compact,
}
const OUT_LABEL: Record<AmountFieldSize, string> = {
  sm: "h-5 text-fu-13",
  lg: "h-5 text-fu-14",
  auto: "h-5 text-fu-14 lg:text-fu-13",
  compact: LABEL_ROW.compact,
}
const OUT_ROW: Record<AmountFieldSize, string> = { sm: "h-9", lg: "h-14", auto: "h-14 lg:h-9", compact: "" }
const OUT_TEXT: Record<AmountFieldSize, string> = {
  sm: "text-fu-24",
  lg: "text-fu-36",
  auto: "text-fu-36 lg:text-fu-24",
  compact: "text-fu-24",
}

/** The receive well: same shell as AmountField, an `<output>` instead of an input. */
export function AmountOutput({ label, value, dim = 3, placeholder = "0", token, balance, size = "auto", className, ...aria }: AmountOutputProps) {
  const { head, tail } = value ? splitDim(value, dim) : { head: placeholder, tail: "" }
  const compact = size === "compact"
  const out = (
    <output
      aria-label={aria["aria-label"]}
      className={cn("block min-w-0 flex-1 truncate font-bold tabular-nums", OUT_TEXT[size], value ? "text-fu-text" : "text-fu-text-2")}
    >
      {head}
      {tail && <span className="text-fu-text-2">{tail}</span>}
    </output>
  )
  if (compact) {
    return (
      <div className={cn(OUT_ROOT.compact, className)}>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className={cn("text-fu-text-2", OUT_LABEL.compact)}>{label}</span>
          {out}
        </div>
        {token}
      </div>
    )
  }
  return (
    <div className={cn(OUT_ROOT[size], className)}>
      <div className={cn("flex items-center justify-between whitespace-nowrap text-fu-text-2", OUT_LABEL[size])}>
        <span>{label}</span>
        {balance && <span>{balance}</span>}
      </div>
      <div className={cn("flex items-center gap-2", OUT_ROW[size])}>
        {out}
        {token}
      </div>
    </div>
  )
}
