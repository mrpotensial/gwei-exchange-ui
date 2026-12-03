"use client"

import * as React from "react"
import { cn } from "../lib/cn"
import { IconSearch, IconClose, IconWarning } from "./icons"
import { Kbd } from "./surface"

// Input (text field with label) ------------------------------------------------------------------

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  /** Label above the field: 13/16/600 grey. */
  label?: React.ReactNode
  /** Error text under the field: 13/18 red, `role="alert"`. Sets `aria-invalid`. */
  error?: React.ReactNode
  /** Help text under the field when there is no error. */
  hint?: React.ReactNode
  /** Icon in front of the text: 18px grey. */
  leadingIcon?: React.ReactNode
  /** Content after the text: a clear button, a unit. */
  trailing?: React.ReactNode
  /** Field height: 52 (r14, forms and login) or 44 (r10, the rename field). */
  fieldSize?: 44 | 52
  /** @deprecated Both field tones use the chip fill. */
  tone?: "raised" | "hover"
  wrapperClassName?: string
}

/** Text field (DESIGN-SYSTEM 3.5). The wrapper draws the amber focus outline with `:focus-within`. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, leadingIcon, trailing, fieldSize = 52, tone: _tone, wrapperClassName, className, id, disabled, ...props },
  ref
) {
  const autoId = React.useId()
  const inputId = id ?? autoId
  const msgId = `${inputId}-msg`
  const hasMsg = Boolean(error || hint)
  return (
    <div className={cn("flex flex-col gap-2", disabled && "opacity-40", wrapperClassName)}>
      {label && (
        <label htmlFor={inputId} className="text-fu-13 font-semibold text-fu-text-2">
          {label}
        </label>
      )}
      <div
        className={cn(
          "fu-field flex items-center gap-3 bg-fu-chip px-4",
          fieldSize === 52 ? "h-[52px] rounded-fu-block" : "h-11 rounded-fu-input px-3"
        )}
      >
        {leadingIcon && <span className="flex flex-none text-fu-text-2">{leadingIcon}</span>}
        <input
          ref={ref}
          id={inputId}
          data-no-ring=""
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={hasMsg ? msgId : undefined}
          className={cn(
            "h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-16 font-semibold text-fu-text outline-none",
            className
          )}
          {...props}
        />
        {trailing}
      </div>
      {hasMsg &&
        (error ? (
          <p id={msgId} role="alert" className="m-0 flex items-start gap-1.5 text-fu-13 leading-[18px] text-fu-down">
            <IconWarning size={14} className="mt-0.5 flex-none" />
            {error}
          </p>
        ) : (
          <p id={msgId} className="m-0 text-fu-13 leading-[18px] text-fu-text-2">
            {hint}
          </p>
        ))}
    </div>
  )
})

// SearchField ------------------------------------------------------------------------------------

export interface SearchFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "onChange" | "value"> {
  value: string
  onValueChange: (value: string) => void
  /** Accessible name. The visible placeholder alone is not a name. */
  "aria-label": string
  /** @deprecated Both search tones use the chip fill. */
  tone?: "panel" | "chip"
  /** `desktop`: h40 pill. `mobile`: h44, 15/500. */
  size?: "desktop" | "mobile"
  /** Key hint shown at the right, for example "/". */
  kbd?: string
  /** Show a clear button while there is text. */
  clearLabel?: string
  wrapperClassName?: string
}

/** Search pill: icon, text, key hint. */
export const SearchField = React.forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { value, onValueChange, tone: _tone, size = "desktop", kbd, clearLabel = "Clear search", wrapperClassName, className, ...props },
  ref
) {
  return (
    <label
      className={cn(
        "fu-field flex min-w-0 items-center gap-2 rounded-fu-pill bg-fu-chip",
        size === "desktop" ? "h-10 pl-4 pr-2" : "h-11 pl-4 pr-2",
        wrapperClassName
      )}
    >
      <IconSearch size={18} className="flex-none text-fu-text-2" />
      <input
        ref={ref}
        type="text"
        role="searchbox"
        data-no-ring=""
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className={cn(
          "h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-text outline-none",
          size === "desktop" ? "text-fu-14" : "text-fu-15 font-medium",
          className
        )}
        {...props}
      />
      {value ? (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={() => onValueChange("")}
          className="flex h-6 w-6 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text-2 hover:bg-fu-hover hover:text-fu-text"
        >
          <IconClose size={14} />
        </button>
      ) : (
        kbd && <Kbd aria-hidden="true">{kbd}</Kbd>
      )}
    </label>
  )
})
