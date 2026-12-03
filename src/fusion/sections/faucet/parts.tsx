"use client"

/**
 * Pieces that the desktop cards and the mobile rows share: the refresh button, the notes and banners, the letter tile
 * and the claim button. Boards: G-Faucet, N-Account-Faucet-Mobile.
 */
import type { FaucetRow } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { openDeposit } from "@/fusion/state/overlays"
import { Button, IconInfo, IconWarning, Skeleton } from "@/fusion/ui"

import type { FaucetController } from "./use-faucet"
import { claimLabel, countdownText, letterOf, monText } from "./model"

/** The refresh arrows of the boards (two arcs). The kit has a different refresh glyph. */
function RefreshGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4" />
    </svg>
  )
}

/** "Refresh balances": loads the balances again. The icon turns while it loads. */
export function RefreshButton({ f, size }: { f: FaucetController; size: 40 | 44 }) {
  return (
    <button
      type="button"
      aria-label="Refresh balances"
      onClick={f.refresh}
      className={cn(
        "flex flex-none items-center justify-center rounded-fu-pill border-0 bg-fu-chip text-fu-text hover:bg-fu-hover",
        size === 44 ? "h-11 w-11" : "h-10 w-10",
      )}
    >
      <span className={cn("flex", f.refreshing && "fu-spin")}>
        <RefreshGlyph size={size === 44 ? 20 : 18} />
      </span>
    </button>
  )
}

/** "Test tokens for trying trading and lending. They have no real value." On Testnet a second line says where the tokens live. */
export function IntroNote({ f, desktop, className }: { f: FaucetController; desktop?: boolean; className?: string }) {
  return (
    <div role="note" className={cn("flex flex-none items-start gap-3 rounded-fu-panel bg-fu-panel text-fu-14", className)}>
      <span className="flex flex-none pt-0 text-fu-text-2">
        <IconInfo size={20} />
      </span>
      <span className="flex flex-col lg:block">
        <span>Test tokens for trying trading and lending. They have no real value.</span>
        {f.testnet && <span className="text-fu-text-2 lg:ml-1.5">Test tokens live on Monad Mainnet. Claims run there.</span>}
      </span>
      {desktop && (
        <div className="ml-auto flex flex-none items-center gap-2 text-fu-13 text-fu-text-2">
          <span>Balances refresh after each claim</span>
          <RefreshButton f={f} size={40} />
        </div>
      )}
    </div>
  )
}

const noGasTitle = "Get a little MON for network fees first"

/** The `noGas` banner. The wallet has no MON: "Deposit MON" is the one amber button of the view. */
export function NoGasBanner({ f, layout }: { f: FaucetController; layout: "desktop" | "mobile" }) {
  const line = `Your wallet has ${monText(f.native)} MON, and each claim is an on-chain transaction.`
  const mobile = layout === "mobile"
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-none rounded-fu-panel bg-fu-panel",
        mobile ? "mt-2 flex-col gap-3 p-4" : "mt-2 items-center justify-between gap-6 px-6 py-3.5",
      )}
    >
      <div className="flex items-start gap-3">
        <span className="flex flex-none pt-0.5 text-fu-text">
          <IconWarning size={20} />
        </span>
        <div className={cn("flex flex-col", mobile ? "gap-0.5" : "gap-1")}>
          <span className={cn("font-bold", mobile ? "text-fu-16 leading-[22px]" : "text-fu-16")}>{noGasTitle}</span>
          <span className="text-fu-14 text-fu-text-2">{line}</span>
        </div>
      </div>
      <Button
        variant="primary"
        size="lg"
        className={cn("text-fu-14 font-extrabold", mobile ? "text-fu-15" : "px-5")}
        fullWidth={mobile}
        onClick={() => openDeposit()}
      >
        Deposit MON
      </Button>
    </div>
  )
}

/** "Need MON for gas?" with the secondary "Deposit MON". It shows while the wallet has gas. */
export function GasNote({ layout }: { layout: "desktop" | "mobile" }) {
  const mobile = layout === "mobile"
  return (
    <div className={cn("flex flex-none rounded-fu-panel bg-fu-panel", mobile ? "flex-col gap-3 p-4" : "items-center justify-between gap-6 px-6 py-3.5")}>
      <div className={cn("flex flex-col gap-1")}>
        <span className={cn("text-fu-16 font-bold", mobile && "leading-[22px]")}>Need MON for gas?</span>
        <span className="text-fu-14 text-fu-text-2">Each claim is an on-chain transaction, so your wallet needs a little MON for network fees.</span>
      </div>
      <Button variant="secondary" size="lg" className={cn("font-bold", mobile ? "text-fu-15" : "px-5 text-fu-14")} fullWidth={mobile} onClick={() => openDeposit()}>
        Deposit MON
      </Button>
    </div>
  )
}

/** The grey disc with the token letter. */
export function LetterTile({ symbol, size }: { symbol: string; size: 40 | 44 }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex flex-none items-center justify-center rounded-fu-round bg-fu-hover font-bold text-fu-text-2",
        size === 44 ? "h-11 w-11 text-fu-18" : "h-10 w-10 text-fu-16",
      )}
    >
      {letterOf(symbol)}
    </span>
  )
}

/**
 * The claim button of one token. States: ready ("Claim 1,000 tUSDC2"), claiming ("Claiming"), no gas ("Needs MON for gas",
 * mobile "Needs MON"), waiting for the cooldown ("Claim again in 0:42", mobile "Wait 0:42"). Only one claim runs at a time; the other buttons are dimmed and off while one runs.
 */
export function ClaimButton({ row, f, layout, className }: { row: FaucetRow; f: FaucetController; layout: "desktop" | "mobile"; className?: string }) {
  const desktop = layout === "desktop"
  const running = f.claiming === row.symbol
  const wait = row.nextClaimAt !== null ? row.nextClaimAt - f.now : 0
  const blockedGas = !f.hasGas
  const cooling = !blockedGas && wait > 0
  const label = running
    ? "Claiming"
    : blockedGas
      ? desktop
        ? "Needs MON for gas"
        : "Needs MON"
      : cooling
        ? desktop
          ? `Claim again in ${countdownText(wait)}`
          : `Wait ${countdownText(wait)}`
        : claimLabel(row, desktop)
  const aria = running
    ? `Claiming ${row.symbol}`
    : blockedGas
      ? `Claim ${row.symbol}, needs MON for gas`
      : cooling
        ? `Claim ${row.symbol}, available in ${countdownText(wait)}`
        : claimLabel(row, true)
  const dim = blockedGas || cooling
  const otherRuns = f.claiming !== null && !running
  return (
    <Button
      variant="pill"
      size="lg"
      loading={running}
      disabled={dim || otherRuns}
      aria-label={aria}
      onClick={() => {
        if (!otherRuns) f.claim(row.symbol)
      }}
      className={cn("font-bold", (dim || running) && "opacity-100", dim && "text-fu-text-2 hover:bg-fu-chip", desktop ? "self-stretch" : "px-4", className)}
    >
      {label}
    </Button>
  )
}

/** Value skeleton for a card or a row while the balances load. */
export function BalanceSkeleton({ layout }: { layout: "desktop" | "mobile" }) {
  if (layout === "mobile") return <Skeleton w={88} h={10} className="my-[3px]" />
  return (
    <div aria-hidden="true" className="flex flex-col items-end gap-1.5">
      <Skeleton w={72} h={12} className="my-1" />
      <Skeleton w={48} h={12} />
    </div>
  )
}
