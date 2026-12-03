"use client"

/**
 * Small form parts that the presets editor and the slippage editor share. Section-only: they follow the boards
 * (G-Presets, G-Slippage), which use a 48px well with a white inset focus ring and a 52 x 32 switch.
 */
import { useId, useState, type ReactNode } from "react"

import { cn } from "@/fusion/lib/cn"

/** 13/20 grey label above a field. */
export function FieldLabel({ htmlFor, id, children, className }: { htmlFor?: string; id?: string; children: ReactNode; className?: string }) {
  const Tag = htmlFor ? "label" : "span"
  return (
    <Tag id={id} htmlFor={htmlFor} className={cn("text-fu-13 leading-5 text-fu-text-2", className)}>
      {children}
    </Tag>
  )
}

export interface DraftFieldProps {
  id: string
  /** The saved value as text. */
  value: string
  /** Unit after the text: "%", "MON". */
  unit?: string
  /** Filter typed text, for example digits and one dot. */
  filter?: (text: string) => string
  /**
   * Called with each filtered change. Return true when the text is a valid value that has been saved. The field keeps the
   * typed text until it loses focus, then it shows the saved value again (so an invalid text never stays). While the typed text is
   * not valid the well shows a red ring and `errorText`.
   */
  onCommit: (text: string) => boolean
  inputMode?: "decimal" | "text"
  placeholder?: string
  height?: 48 | 56
  /** Text size: 16 on desktop and in dialogs, 17 on the mobile sheet. */
  size?: 16 | 17
  unitTone?: "muted" | "text"
  /** White inset ring while the field is not focused (the slippage sheet opened from "Adjust"). */
  ring?: boolean
  ariaLabel?: string
  /** Shown under the well while the typed text is not a valid value. Errors are red (the one colour rule that allows it). */
  errorText?: string
  maxLength?: number
  className?: string
}

/** A text well with a unit. It saves while the user types and shows the saved value after blur. */
export function DraftField({
  id,
  value,
  unit,
  filter,
  onCommit,
  inputMode = "decimal",
  placeholder,
  height = 48,
  size = 16,
  unitTone = "muted",
  ring = false,
  ariaLabel,
  errorText,
  maxLength,
  className,
}: DraftFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [bad, setBad] = useState(false)
  const errId = `${id}-error`
  return (
    <>
      <div
        style={bad ? { boxShadow: INVALID_RING } : undefined}
        className={cn(
          "fu-well box-border flex items-center gap-2 rounded-fu-block bg-fu-chip px-4",
          height === 48 ? "h-12" : "h-14",
          ring && "shadow-fu-ring-well",
          className
        )}
      >
        <input
          id={id}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          data-no-ring=""
          maxLength={maxLength}
          aria-label={ariaLabel}
          aria-invalid={bad || undefined}
          aria-describedby={bad && errorText ? errId : undefined}
          placeholder={placeholder}
          value={draft ?? value}
          onChange={(e) => {
            const text = filter ? filter(e.target.value) : e.target.value
            setDraft(text)
            const ok = onCommit(text)
            setBad(!ok && text !== "")
          }}
          onBlur={() => {
            setDraft(null)
            setBad(false)
          }}
          className={cn(
            "m-0 min-w-0 flex-1 border-0 bg-transparent p-0 font-bold text-fu-text outline-none placeholder:font-bold placeholder:text-fu-text-2",
            size === 16 ? "text-fu-16" : "text-fu-17",
            height === 48 ? "h-12" : "h-14"
          )}
        />
        {unit && <span className={cn("flex-none font-semibold", unitTone === "text" ? "text-fu-text" : "text-fu-text-2", size === 17 ? "text-fu-17 font-bold" : "text-fu-14")}>{unit}</span>}
      </div>
      {bad && errorText && <FieldError id={errId}>{errorText}</FieldError>}
    </>
  )
}

/** Red ring of a well with an invalid value. Inline, so it also wins over the focus ring. */
export const INVALID_RING = "inset 0 0 0 1.5px var(--down)"

/** The error line under a field: 13/18 red. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="m-0 text-fu-13 leading-[18px] text-fu-down">
      {children}
    </p>
  )
}

/** The 52 x 32 switch of the presets boards: white track and ink knob when on. */
export function Toggle({ checked, onCheckedChange, "aria-labelledby": labelledBy }: { checked: boolean; onCheckedChange: (checked: boolean) => void; "aria-labelledby": string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      onClick={() => onCheckedChange(!checked)}
      className={cn("box-border flex h-8 w-[52px] flex-none cursor-pointer rounded-fu-pill border-0 p-[3px]", checked ? "bg-fu-text" : "bg-fu-chip")}
    >
      <span
        aria-hidden="true"
        className={cn("h-[26px] w-[26px] rounded-fu-round transition-transform duration-150 ease-out motion-reduce:transition-none", checked ? "translate-x-5 bg-fu-ground" : "translate-x-0 bg-fu-text-2")}
      />
    </button>
  )
}

/** A stable id for a field label pair. */
export function useFieldId(name: string): string {
  return `${name}-${useId().replace(/:/g, "")}`
}
