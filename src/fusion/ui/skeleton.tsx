import * as React from "react"
import { cn } from "../lib/cn"

export interface SkeletonProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Width in px or any CSS length. Default 80. */
  w?: number | string
  /** Height in px: 12 for values, 10 for secondary lines. Default 12. */
  h?: number | string
  /** A circle (logo placeholder). `w` sets the diameter. */
  circle?: boolean
  /** The fainter fill for secondary lines and idle rows. */
  faint?: boolean
  /** Pulse (opacity 0.55 over 1.6s). Off under reduced motion. Default false: boards animate only some lists. */
  pulse?: boolean
}

/** Skeleton block: a pill visible on both ground and panel. Replace values only and keep the row height. */
export function Skeleton({ w = 80, h = 12, circle, faint, pulse, className, style, ...props }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block flex-none", circle ? "rounded-fu-round" : "rounded-fu-pill", faint ? "bg-fu-chip" : "bg-fu-hover", pulse && "fu-pulse", className)}
      style={{ width: w, height: circle ? w : h, ...style }}
      {...props}
    />
  )
}

export interface SkeletonGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  /** What is loading: "Loading quote". */
  label: string
}

/** Wrapper for a skeleton region: `aria-busy` and a name for screen readers. */
export function SkeletonGroup({ label, className, children, ...props }: SkeletonGroupProps) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={className} {...props}>
      {children}
    </div>
  )
}

export interface SkeletonRowProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Logo placeholder diameter. 0 hides it. Default 32. */
  avatar?: number
  /** Widths of the left lines. Default two lines: 96 and 64. */
  lines?: number[]
  /** Widths of the right values. Default one value: 72. */
  values?: number[]
  /** Row height in px. Keep it equal to the real row. Default 56. */
  height?: number
  pulse?: boolean
}

/** Skeleton row for a list: logo, two lines on the left, values on the right. */
export function SkeletonRow({ avatar = 32, lines = [96, 64], values = [72], height = 56, pulse, className, style, ...props }: SkeletonRowProps) {
  return (
    <div className={cn("flex items-center gap-4 px-4", className)} style={{ height, ...style }} {...props}>
      {avatar > 0 && <Skeleton circle w={avatar} pulse={pulse} />}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {lines.map((w, i) => (
          <Skeleton key={i} w={w} h={i === 0 ? 12 : 10} faint={i > 0} pulse={pulse} />
        ))}
      </div>
      <div className="flex flex-none flex-col items-end gap-1.5">
        {values.map((w, i) => (
          <Skeleton key={i} w={w} h={i === 0 ? 12 : 10} faint={i > 0} pulse={pulse} />
        ))}
      </div>
    </div>
  )
}
