import { cn } from "@/fusion/lib/cn"

/** The 64 x 6 utilization bar of the desktop table: `--chip` track, `--bar-1` fill. */
export function UtilizationBar({ value, className }: { value: number; className?: string }) {
  const w = Math.min(100, Math.max(0, value))
  return (
    <div aria-hidden="true" className={cn("h-1.5 w-16 flex-none rounded-fu-pill bg-fu-chip", className)}>
      <div className="h-1.5 rounded-fu-pill bg-fu-bar-1" style={{ width: `${w}%` }} />
    </div>
  )
}
