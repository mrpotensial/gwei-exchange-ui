"use client"

/**
 * "Pair not found" (N-Trade-NotFound, N-Trade-NotFound-Mobile `kind: invalid`): a centred panel with the address that was
 * typed, "Go to Markets" (the one amber button) and "Search tokens". Mobile adds the "Trade" title row with no avatar (the board has none).
 */
import Link from "next/link"

import { TestnetChip } from "@/fusion/shell"
import { openSearch } from "@/fusion/state/overlays"
import { Button } from "@/fusion/ui"

function SearchOffIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5M8.5 8.5l5 5M13.5 8.5l-5 5" />
    </svg>
  )
}

/** The address as the board writes it: "0x12ab…zz". A short or odd value is shown whole. */
export function shortInvalid(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-2)}` : address
}

export function PairNotFound({ address }: { address: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">Trade</h1>
      <div className="flex h-11 flex-none items-center justify-between gap-2 lg:hidden">
        <p className="m-0 text-[28px] font-bold leading-9 tracking-[-0.01em]" aria-hidden="true">Trade</p>
        <TestnetChip />
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center pb-[94px] lg:pb-2">
        <section
          aria-labelledby="nf-title"
          className="flex w-full flex-none flex-col items-center gap-4 rounded-fu-panel bg-fu-panel px-6 pb-6 pt-8 text-center lg:w-[480px] lg:p-8"
        >
          <span aria-hidden="true" className="flex h-14 w-14 flex-none items-center justify-center rounded-fu-round text-fu-text">
            <SearchOffIcon />
          </span>
          <div className="flex flex-col items-center gap-2">
            <h2 id="nf-title" className="m-0 text-fu-20 font-bold leading-7 tracking-[-0.01em] text-fu-text">
              Pair not found
            </h2>
            <p className="m-0 break-all text-fu-15 leading-[22px] text-fu-text-2 lg:text-fu-14 lg:leading-5">
              <span className="font-semibold text-fu-text">{shortInvalid(address)}</span> is not a valid token address.
            </p>
          </div>
          <div className="mt-2 flex flex-col gap-2 self-stretch">
            <Button asChild variant="primary" size="xl" fullWidth className="h-[52px] lg:h-12">
              <Link href="/markets">Go to Markets</Link>
            </Button>
            <button
              type="button"
              onClick={() => openSearch()}
              className="flex h-[52px] items-center justify-center rounded-fu-pill border-0 bg-transparent text-fu-16 font-semibold text-fu-text hover:bg-fu-chip lg:h-10 lg:text-fu-14"
            >
              Search tokens
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
