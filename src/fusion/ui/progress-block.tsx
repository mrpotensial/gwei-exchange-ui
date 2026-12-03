import * as React from "react"
import { cn } from "../lib/cn"
import { Spinner } from "./spinner"
import { IconCheck, IconCross, IconMinus } from "./icons"

export type StepStatus = "idle" | "active" | "done" | "failed" | "skipped"

export interface ProgressStep {
  id: string
  /** The action: "Approving USDC", "Buying WMON". */
  label: string
  status: StepStatus
}

export interface ProgressBlockProps extends React.HTMLAttributes<HTMLDivElement> {
  steps: ReadonlyArray<ProgressStep>
  /** Show "1 of 2 · " before each label. Default: when there is more than one step. */
  numbered?: boolean
}

/**
 * The step list that replaces the primary button while an order submits. It reads
 * "1 of 2 · Approving USDC" with a check when done, then "2 of 2 · Buying WMON" with a spinner.
 * The block is a polite live region. Inputs stay locked while it shows.
 */
export function ProgressBlock({ steps, numbered, className, ...props }: ProgressBlockProps) {
  const showNumbers = numbered ?? steps.length > 1
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex flex-col justify-center rounded-fu-block px-4 py-1", className)}
      {...props}
    >
      {steps.map((s, i) => (
        <div
          key={s.id}
          className={cn(
            "flex h-5 items-center gap-2 text-fu-13",
            s.status === "active" ? "font-semibold text-fu-text" : "font-normal",
            s.status === "done" && "text-fu-text-2",
            s.status === "idle" && "text-fu-text-2",
            s.status === "skipped" && "text-fu-text-2 line-through",
            s.status === "failed" && "font-semibold text-fu-down"
          )}
        >
          <span className="flex h-3.5 w-3.5 flex-none items-center justify-center">
            {s.status === "done" ? (
              <IconCheck size={14} />
            ) : s.status === "active" ? (
              <Spinner size={14} ring="#4B4D5C" />
            ) : s.status === "failed" ? (
              <IconCross size={14} />
            ) : s.status === "skipped" ? (
              <IconMinus size={14} />
            ) : (
              <span className="box-border h-3.5 w-3.5 rounded-fu-round border-2 border-solid border-fu-radio-ring" />
            )}
          </span>
          <span className="min-w-0 truncate">
            {showNumbers ? `${i + 1} of ${steps.length} · ` : ""}
            {s.label}
          </span>
        </div>
      ))}
    </div>
  )
}
