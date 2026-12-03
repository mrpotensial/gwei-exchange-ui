import Link from "next/link"

import { GweiMark } from "../ui"

/** The mark and the "gwei" wordmark. Goes to Markets (owner decision: no home page). */
export function Logo() {
  return (
    <Link href="/markets" aria-label="Gwei home" className="flex items-center gap-2 rounded-fu-sm">
      <GweiMark width={32} />
      <span className="text-[24px] font-extrabold leading-none tracking-[-0.02em] text-fu-text">gwei</span>
    </Link>
  )
}
