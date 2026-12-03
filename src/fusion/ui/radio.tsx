"use client"

import * as React from "react"
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { cn } from "../lib/cn"
import { IconCheck } from "./icons"

/** Radio group: the Radix root with a vertical gap of 8. Items are `Radio` or `RadioTile`. */
export const RadioGroup = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root>
>(function RadioGroup({ className, ...props }, ref) {
  return <RadioGroupPrimitive.Root ref={ref} className={cn("flex flex-col gap-2", className)} {...props} />
})

/** The 24px indicator: selected is a white disc with an ink check, unselected is a 2px ring. */
function Indicator({ checked, size = 24 }: { checked: boolean; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "box-border flex flex-none items-center justify-center rounded-fu-round",
        checked ? "bg-fu-text text-fu-ink" : "border-2 border-solid border-fu-radio-ring bg-transparent"
      )}
      style={{ width: size, height: size }}
    >
      {checked && <IconCheck size={Math.round(size * 0.6)} strokeWidth={2.5} />}
    </span>
  )
}

export interface RadioProps extends Omit<React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item>, "children"> {
  /** Visible label. For an icon only radio pass `aria-label`. */
  label?: React.ReactNode
}

/** Bare radio with an optional label to the right. Use inside RadioGroup. */
export const Radio = React.forwardRef<React.ElementRef<typeof RadioGroupPrimitive.Item>, RadioProps>(function Radio(
  { label, className, ...props },
  ref
) {
  return (
    <RadioGroupPrimitive.Item
      ref={ref}
      className={cn("group flex items-center gap-3 border-0 bg-transparent p-0 text-left text-fu-14 text-fu-text disabled:opacity-40", className)}
      {...props}
    >
      <RadioIndicatorSlot />
      {label}
    </RadioGroupPrimitive.Item>
  )
})

/** Reads `data-state` from the item through CSS so the indicator needs no extra state. */
function RadioIndicatorSlot({ size = 24 }: { size?: number }) {
  return (
    <>
      <span
        aria-hidden="true"
        className="box-border flex-none rounded-fu-round border-2 border-solid border-fu-radio-ring group-data-[state=checked]:hidden"
        style={{ width: size, height: size }}
      />
      <span
        aria-hidden="true"
        className="hidden flex-none items-center justify-center rounded-fu-round bg-fu-text text-fu-ink group-data-[state=checked]:flex"
        style={{ width: size, height: size }}
      >
        <IconCheck size={Math.round(size * 0.6)} strokeWidth={2.5} />
      </span>
    </>
  )
}

export interface RadioTileProps extends Omit<React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item>, "children"> {
  /** Name, 16/700. */
  label: React.ReactNode
  /** Sub line, 13px grey. */
  description?: React.ReactNode
  /** @deprecated Radio tiles share the chip fill. */
  onRaised?: boolean
}

/** Radio tile (Settings network and preset choices): min height 56, r14, chip fill. */
export const RadioTile = React.forwardRef<React.ElementRef<typeof RadioGroupPrimitive.Item>, RadioTileProps>(
  function RadioTile({ label, description, onRaised: _onRaised, className, ...props }, ref) {
    return (
      <RadioGroupPrimitive.Item
        ref={ref}
        className={cn(
          "group flex min-h-14 w-full items-center justify-between gap-3 rounded-fu-block border-0 bg-fu-chip px-4 py-2 text-left hover:bg-fu-hover disabled:opacity-40 data-[state=checked]:bg-fu-hover",
          className
        )}
        {...props}
      >
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-fu-16 font-bold text-fu-text">{label}</span>
          {description && <span className="text-fu-13 text-fu-text-2">{description}</span>}
        </span>
        <RadioIndicatorSlot />
      </RadioGroupPrimitive.Item>
    )
  }
)

// Checkbox ---------------------------------------------------------------------------------------

export interface CheckboxProps extends Omit<React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>, "children"> {
  label?: React.ReactNode
}

/** Checkbox: 22px box, r6, chip fill. Checked is a white fill with an ink check. */
export const Checkbox = React.forwardRef<React.ElementRef<typeof CheckboxPrimitive.Root>, CheckboxProps>(function Checkbox(
  { label, className, ...props },
  ref
) {
  const box = (
    <CheckboxPrimitive.Root
      ref={ref}
      className={cn(
        "box-border flex h-[22px] w-[22px] flex-none items-center justify-center rounded-fu-xs border-0 bg-fu-chip p-0 text-fu-ink hover:bg-fu-hover",
        "data-[state=checked]:border-2 data-[state=checked]:border-solid data-[state=checked]:border-fu-text data-[state=checked]:bg-fu-text disabled:opacity-40",
        label ? undefined : className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator>
        <IconCheck size={14} strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
  if (!label) return box
  return (
    <label className={cn("flex cursor-pointer items-center gap-3 text-fu-14 text-fu-text", className)}>
      {box}
      {label}
    </label>
  )
})

export { Indicator as RadioIndicator }
