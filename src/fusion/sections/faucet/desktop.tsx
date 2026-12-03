"use client"

/**
 * Faucet, desktop layout (1024px and wider). Board: G-Faucet (default, noGas, claimError, loading).
 * The intro note, the optional no-gas banner, two groups of three token cards, and the gas note.
 * The page never scrolls. Only the card area scrolls, when the window is too short for it.
 */
import type { FaucetRow } from "@/fusion/data"
import { Button, ErrorState } from "@/fusion/ui"

import { BalanceSkeleton, ClaimButton, GasNote, IntroNote, LetterTile, NoGasBanner } from "./parts"
import { balanceIsDim, balanceText, countText, usdText } from "./model"
import type { FaucetController } from "./use-faucet"
import { cn } from "@/fusion/lib/cn"

function TokenCard({ row, f }: { row: FaucetRow; f: FaucetController }) {
  return (
    <article aria-label={`${row.symbol} faucet`} aria-busy={f.loading || undefined} className="flex flex-col gap-3 rounded-fu-panel bg-fu-panel p-4 [@media(max-height:840px)]:gap-2 [@media(max-height:840px)]:p-3">
      <div className="flex items-center gap-3">
        <LetterTile symbol={row.symbol} size={44} />
        <div className="flex min-w-0 flex-col">
          <span className="text-fu-18 font-bold tracking-normal">{row.symbol}</span>
          <span className="truncate text-fu-13 text-fu-text-2">{row.name}</span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-fu-block p-4 [@media(max-height:840px)]:px-4 [@media(max-height:840px)]:py-3">
        <span className="text-fu-13 text-fu-text-2">Your balance</span>
        {f.loading ? (
          <BalanceSkeleton layout="desktop" />
        ) : (
          <div className="flex min-w-0 flex-col items-end gap-0.5">
            <span aria-live="polite" className={cn("text-fu-16 font-bold leading-5", balanceIsDim(row) ? "text-fu-text-2" : "text-fu-text")}>
              {balanceText(row)}
            </span>
            <span className="text-fu-13 text-fu-text-2">{usdText(row)}</span>
          </div>
        )}
      </div>
      <ClaimButton row={row} f={f} layout="desktop" />
    </article>
  )
}

function Group({ label, rows, f }: { label: string; rows: FaucetRow[]; f: FaucetController }) {
  return (
    <section aria-label={label} className="flex flex-col gap-2">
      <div className="flex h-8 items-baseline gap-3 px-2">
        <h2 className="m-0 text-fu-18 font-bold leading-8">{label}</h2>
        <span className="text-fu-13 text-fu-text-2">{countText(rows.length)}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {rows.map((r) => (
          <TokenCard key={r.symbol} row={r} f={f} />
        ))}
      </div>
    </section>
  )
}

export function FaucetDesktop({ f }: { f: FaucetController }) {
  return (
    <div className="hidden min-h-0 flex-1 flex-col lg:flex">
      <IntroNote f={f} desktop className="items-center px-5 py-3" />
      {!f.hasGas && <NoGasBanner f={f} layout="desktop" />}
      <div className="fu-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto py-2">
        <div className="my-auto flex flex-col gap-3">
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
            </>
          )}
        </div>
      </div>
      {f.hasGas && !f.failed && <GasNote layout="desktop" />}
    </div>
  )
}
