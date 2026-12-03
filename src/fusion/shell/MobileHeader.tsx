"use client"

import Link from "next/link"

import { useIdentity } from "../data"
import { cn } from "../lib/cn"
import { openLogin, openSearch, overlays, useOverlayOpen } from "../state/overlays"
import { Button, GweiMark, IconSearch, Skeleton } from "../ui"
import { NetworkDot } from "./network"
import { useAccountSummary, useDisplayNetwork } from "./hooks"

/** The 44px circle with the first two hex digits of the active address. Opens the account sheet. */
export function MobileAvatarButton({ className }: { className?: string }) {
  const account = useAccountSummary()
  return (
    <button
      type="button"
      onClick={() => overlays.open("account")}
      aria-label={`Account ${account.shortAddress}`}
      aria-haspopup="dialog"
      className={cn("flex h-11 w-11 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-14 font-bold text-fu-text", className)}
    >
      {account.initials.toUpperCase()}
    </button>
  )
}

/** "Testnet" chip. Shows on Testnet only and opens the network sheet. */
export function TestnetChip({ className }: { className?: string }) {
  const network = useDisplayNetwork()
  if (network !== "testnet") return null
  return (
    <button
      type="button"
      onClick={() => overlays.open("network")}
      aria-label="Network: Monad Testnet"
      aria-haspopup="dialog"
      className={cn("flex h-11 flex-none items-center gap-1.5 rounded-fu-pill bg-fu-chip pl-2.5 pr-3 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover", className)}
    >
      <NetworkDot network="testnet" />
      Testnet
    </button>
  )
}

/** The account side of a mobile header: the avatar when logged in, "Log in" when not, a placeholder while the session loads. */
export function MobileAccountSlot() {
  const { status } = useIdentity()
  const installOpen = useOverlayOpen("install")
  // One amber button for each view: the update card holds the amber one while it shows, as the install sheet does.
  const updateOpen = useOverlayOpen("update")
  if (status === "loggedIn") return <MobileAvatarButton />
  if (status === "loading") return <Skeleton circle w={44} aria-label="Loading account" />
  return (
    <Button variant={installOpen || updateOpen ? "pill" : "primary"} size="lg" className="h-11 px-5 font-extrabold" onClick={() => openLogin({ reason: "menu" })}>
      Log in
    </Button>
  )
}

/**
 * Header of Markets, Lend and the other list pages on mobile (44px): the mark, the search pill, the Testnet chip on
 * Testnet, and the account slot. A page with its own header (Trade, Portfolio, Settings) builds it from the parts above.
 */
export function MobileTopBar({ className, hideAccount = false }: { className?: string; hideAccount?: boolean }) {
  return (
    <header className={cn("flex h-11 flex-none items-center gap-3 lg:hidden", className)}>
      <Link
        href="/markets"
        aria-label="Gwei home"
        // 32px mark, 44 x 44 hit area from the pseudo-element.
        className="relative flex flex-none before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']"
      >
        <GweiMark width={32} />
      </Link>
      <button
        type="button"
        onClick={() => openSearch()}
        aria-label="Search tokens and pairs"
        aria-haspopup="dialog"
        className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-fu-pill bg-fu-chip px-4 text-left text-fu-15 font-medium text-fu-text-2 hover:bg-fu-hover"
      >
        <IconSearch size={18} className="flex-none" />
        <span className="truncate">Search tokens</span>
      </button>
      <TestnetChip />
      {!hideAccount && <MobileAccountSlot />}
    </header>
  )
}
