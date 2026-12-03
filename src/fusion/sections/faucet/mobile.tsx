"use client"

/**
 * Faucet, mobile layout (below 1024px). Board: N-Account-Faucet-Mobile (default, noGas, claimError, loading).
 * Header (back to Lend, refresh), title, intro note, optional no-gas banner, then the two groups as rows in one scrolling area.
 * The logged-out page is `FaucetGate` in `gate.tsx`.
 */
import Link from "next/link"

import type { FaucetRow } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { TABBAR_SPACE } from "@/fusion/shell/routes"
import { Button, ErrorState, IconChevronLeft } from "@/fusion/ui"

import { BalanceSkeleton, ClaimButton, GasNote, IntroNote, LetterTile, NoGasBanner, RefreshButton } from "./parts"
import { balanceIsDim, balanceText, countText } from "./model"
import type { FaucetController } from "./use-faucet"

function TokenRow({ row, f }: { row: FaucetRow; f: FaucetController }) {
  return (
    <div role="group" aria-label={`${row.symbol}, ${row.name}`} aria-busy={f.loading || undefined} className="flex h-[72px] items-center gap-3 rounded-fu-panel bg-fu-panel px-3">
      <LetterTile symbol={row.symbol} size={40} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-fu-16 font-semibold leading-5">{row.symbol}</span>
        {f.loading ? (
          <BalanceSkeleton layout="mobile" />
        ) : (
          <span aria-live="polite" className="whitespace-nowrap text-fu-13 text-fu-text-2">
            Balance <span className={cn("font-semibold", balanceIsDim(row) ? "text-fu-text-2" : "text-fu-text")}>{balanceText(row)}</span>
          </span>
        )}
      </div>
      <ClaimButton row={row} f={f} layout="mobile" />
    </div>
  )
}

function Group({ label, rows, f }: { label: string; rows: FaucetRow[]; f: FaucetController }) {
  return (
    <section aria-label={label} className="flex flex-none flex-col gap-1">
      <div className="flex h-7 items-baseline gap-2 px-1">
        <h2 className="m-0 text-fu-17 font-bold">{label}</h2>
        <span className="text-fu-13 text-fu-text-2">{countText(rows.length)}</span>
      </div>
      <div className="flex flex-col gap-1 rounded-fu-panel p-1">
        {rows.map((r) => (
          <TokenRow key={r.symbol} row={r} f={f} />
        ))}
      </div>
    </section>
  )
}

export function FaucetMobile({ f }: { f: FaucetController }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:hidden">
      <header className="flex h-11 flex-none items-center justify-between gap-3">
        <Link
          href="/lend"
          aria-label="Back to Lend"
          className="flex h-11 items-center gap-1 rounded-fu-pill bg-fu-chip pl-2 pr-4 text-fu-15 font-semibold text-fu-text hover:bg-fu-hover"
        >
          <IconChevronLeft size={20} />
          Lend
        </Link>
        <RefreshButton f={f} size={44} />
      </header>
      <p className="m-0 mt-4 flex-none text-fu-28 font-bold" aria-hidden="true">Test token faucet</p>
      <IntroNote f={f} className="mt-3 px-4 py-3" />
      {!f.hasGas && <NoGasBanner f={f} layout="mobile" />}
      <div className="fu-no-scrollbar mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto" style={{ paddingBottom: TABBAR_SPACE }}>
        {f.failed ? (
          <ErrorState
            title="Couldn’t load the test tokens."
            action={
              <Button variant="secondary" size="lg" onClick={f.refresh}>
                Try again
              </Button>
            }
          />
        ) : (
          <>
            <Group label="Stablecoins" rows={f.groups.stable} f={f} />
            <Group label="Crypto" rows={f.groups.crypto} f={f} />
            {f.hasGas && <GasNote layout="mobile" />}
          </>
        )}
      </div>
    </div>
  )
}
