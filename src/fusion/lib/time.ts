"use client"

import { useEffect, useState } from "react"

/** Short relative time: "2s ago", "5m ago", "3h ago", "2d ago". Below 1 second gives "just now". */
export function timeAgo(from: number | Date, now: number | Date = Date.now()): string {
  const a = typeof from === "number" ? from : from.getTime()
  const b = typeof now === "number" ? now : now.getTime()
  const s = Math.max(0, Math.floor((b - a) / 1000))
  if (s < 1) return "just now"
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return `${d}d ago`
}

/** Whole seconds between two instants, never negative. */
export function secondsSince(from: number | Date, now: number | Date = Date.now()): number {
  const a = typeof from === "number" ? from : from.getTime()
  const b = typeof now === "number" ? now : now.getTime()
  return Math.max(0, Math.floor((b - a) / 1000))
}

/** Clock value in milliseconds that updates every `intervalMs`. Use it to refresh "2s ago" text. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState<number>(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}
