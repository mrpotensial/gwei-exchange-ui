"use client"

import { useEffect, useRef, type RefObject } from "react"

/**
 * Infinite scroll inside a panel: `onReach` runs when the sentinel enters the scroll area (160px early). The observer is created again
 * when `watch` changes, so a list that is still short after a page loaded asks for the next page.
 *
 *   const sentinel = useEndReached(scrollRef, hasMore && !loading, loadMore, rows.length)
 *   <div ref={sentinel} />   // the last child of the scroll area
 */
export function useEndReached(root: RefObject<HTMLElement | null>, enabled: boolean, onReach: () => void, watch: unknown): RefObject<HTMLDivElement | null> {
  const sentinel = useRef<HTMLDivElement | null>(null)
  const reach = useRef(onReach)
  reach.current = onReach
  useEffect(() => {
    const el = sentinel.current
    if (!enabled || !el || typeof IntersectionObserver === "undefined") return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) reach.current()
      },
      { root: root.current, rootMargin: "0px 0px 160px 0px" }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [root, enabled, watch])
  return sentinel
}
