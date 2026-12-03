"use client"

import Link from "next/link"

import { useFaucetAvailability, useIdentity } from "../data"
import { cn } from "../lib/cn"
import { openDeposit, openLogin, openSearch, useOverlayOpen } from "../state/overlays"
import { Button, IconButton, IconGear, IconSearch, Skeleton } from "../ui"
import { AccountMenu } from "./AccountMenu"
import { Logo } from "./Logo"
import { NetworkChip } from "./network"
import { NAV_ITEMS, loginIsPrimary } from "./routes"
import { useShellRoute, useTradeHref } from "./hooks"

/** Primary navigation: Trade, Markets, Lend, Portfolio, Faucet. Faucet hides with `NEXT_PUBLIC_FAUCET_ENABLED=false`. */
function NavLinks() {
  const { nav } = useShellRoute()
  const tradeHref = useTradeHref()
  const faucet = useFaucetAvailability()
  return (
    <nav aria-label="Primary" className="flex items-center gap-1">
      {NAV_ITEMS.filter((n) => n.id !== "faucet" || faucet.enabled).map((n) => {
        const active = nav === n.id
        return (
          <Link
            key={n.id}
            href={n.id === "trade" ? tradeHref : n.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 items-center rounded-fu-pill px-3 text-fu-14 font-semibold",
              active ? "bg-fu-hover text-fu-text" : "text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"
            )}
          >
            {n.label}
          </Link>
        )
      })}
    </nav>
  )
}

/** The search field. It looks like an input and opens the search overlay. The "/" key does the same. */
function SearchField() {
  return (
    <>
      <button
        type="button"
        onClick={() => openSearch()}
        aria-label="Search tokens and pairs"
        aria-haspopup="dialog"
        className="hidden h-10 w-full max-w-[420px] items-center gap-2 rounded-fu-pill bg-fu-chip pl-4 pr-2 text-left text-fu-14 text-fu-text-2 xl:flex"
      >
        <IconSearch size={18} className="flex-none" />
        <span className="min-w-0 flex-1 truncate">Search tokens and pairs</span>
        <span aria-hidden="true" className="flex h-6 w-6 flex-none items-center justify-center rounded-fu-pill bg-fu-chip-faint text-fu-13 font-semibold text-fu-text-2">
          /
        </span>
      </button>
      {/* 1024 to 1279: the three groups need the room, so the field becomes an icon button. */}
      <IconButton aria-label="Search tokens and pairs" tone="chip" size={40} onClick={() => openSearch()} className="xl:hidden">
        <IconSearch size={18} />
      </IconButton>
    </>
  )
}

function RightGroup() {
  const { status } = useIdentity()
  const { pathname } = useShellRoute()
  const installOpen = useOverlayOpen("install")
  const loginOpen = useOverlayOpen("login")
  const updateOpen = useOverlayOpen("update")
  // One amber button for each view: the install dialog, the session dialog and the update card hold the amber one while they are open.
  const primary = loginIsPrimary(pathname) && !installOpen && !loginOpen && !updateOpen
  const onSettings = pathname === "/settings" || pathname.startsWith("/settings/")

  return (
    <div className="flex items-center justify-end gap-2 justify-self-end">
      <NetworkChip />
      <IconButton asChild aria-label="Settings" size={40} tone="ghost" className={onSettings ? "bg-fu-hover text-fu-text" : undefined}>
        <Link href="/settings" aria-current={onSettings ? "page" : undefined}>
          <IconGear size={20} />
        </Link>
      </IconButton>
      {status === "loggedIn" ? (
        <>
          <Button variant="secondary" size="md" onClick={() => openDeposit()}>
            Deposit
          </Button>
          <AccountMenu />
        </>
      ) : status === "loading" ? (
        <Skeleton w={88} h={40} aria-label="Loading account" className="rounded-fu-pill" />
      ) : (
        <Button variant={primary ? "primary" : "pill"} size="md" className="px-6" onClick={() => openLogin({ reason: "menu" })}>
          Log in
        </Button>
      )}
    </div>
  )
}

/**
 * Desktop top bar: 64px, three columns. Logo and nav on the left, the search field on the page centre, the network chip,
 * settings, Deposit and the account pill (or "Log in") on the right. Hidden below 1024px.
 */
export function TopBar() {
  return (
    <header className="hidden h-16 flex-none grid-cols-[minmax(min-content,1fr)_auto_minmax(min-content,1fr)] items-center gap-x-4 px-2 lg:grid xl:grid-cols-[minmax(min-content,1fr)_minmax(200px,420px)_minmax(min-content,1fr)]">
      <div className="flex items-center justify-self-start gap-5">
        <Logo />
        <NavLinks />
      </div>
      <div className="flex min-w-0 justify-center">
        <SearchField />
      </div>
      <RightGroup />
    </header>
  )
}
