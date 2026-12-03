"use client"

/**
 * Small pieces of the Lend list that desktop and mobile share. Sizes come from the boards (L2-Lend, L2-Lend-Mobile,
 * N-Global-LoggedOut-Lend, N-Global-LoggedOut-Lend-Mobile).
 */
import Link from "next/link"

import { useFaucetAvailability } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { TokenIcon } from "@/fusion/ui"

import { lettersOf, type ListRow } from "./model"

/** The "Example data" chip. It shows only while the rates are mock data (`isExampleRates`). */
export function ExampleDataChip({ className }: { className?: string }) {
  return (
    <span className={cn("flex h-6 flex-none items-center rounded-fu-pill bg-fu-chip px-3 text-fu-13 font-semibold text-fu-text-2", className)}>
      Example data
    </span>
  )
}

/**
 * "Test tokens · Get more". The link goes to the Faucet. With the faucet switched off (`NEXT_PUBLIC_FAUCET_ENABLED=false`) only the
 * label "Test tokens" stays: the page still says what the tokens are, and no link leads to a page that is gone.
 */
export function TestTokensLine({ layout }: { layout: "desktop" | "mobile" }) {
  const faucet = useFaucetAvailability().enabled
  if (layout === "desktop") {
    return (
      <p className="m-0 flex items-center gap-1 text-fu-13 text-fu-text-2">
        <span>{faucet ? "Test tokens ·" : "Test tokens"}</span>
        {faucet && (
          <Link href="/faucet" className="flex h-6 items-center gap-0.5 rounded-fu-pill px-2 font-semibold text-fu-text hover:bg-fu-chip">
            Get more
          </Link>
        )}
      </p>
    )
  }
  if (!faucet) return <p className="m-0 flex h-6 flex-none items-center text-fu-13 text-fu-text-2">Test tokens</p>
  return (
    // No chevron: "Get more" is the white, bold part. The look stays 24px high; the ::before grows the hit area to 44px.
    <Link
      href="/faucet"
      className="relative flex h-6 flex-none items-center gap-1 text-fu-13 text-fu-text-2 no-underline before:absolute before:inset-x-0 before:-inset-y-[10px] before:content-['']"
    >
      Test tokens · <span className="font-semibold text-fu-text">Get more</span>
    </Link>
  )
}

/** The logo of a market: the token logo, or the two letter monogram when the logo is missing or fails. */
export function MarketLogo({ symbol, logoUrl, size }: { symbol: string; logoUrl: string | null; size: number }) {
  return <TokenIcon src={logoUrl} symbol={lettersOf(symbol)} size={size} />
}

/**
 * The market logo with a 14px dot on its bottom right for a market you are in: green for a supply, amber for a borrow (a borrow
 * wins, as in the sub line). The dot makes your markets easy to find in a long list.
 */
export function MarketLogoWithDot({ row, size }: { row: Pick<ListRow, "symbol" | "logoUrl" | "youBorrow" | "youSupply">; size: number }) {
  const borrow = row.youBorrow !== null
  return (
    <span className="relative flex flex-none">
      <MarketLogo symbol={row.symbol} logoUrl={row.logoUrl} size={size} />
      {(borrow || row.youSupply !== null) && (
        <span
          aria-label={borrow ? "You borrow" : "You supply"}
          className={cn(
            "absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-fu-round border-[3px] border-solid border-fu-ground",
            borrow ? "bg-fu-amber" : "bg-fu-up"
          )}
        />
      )}
    </span>
  )
}
