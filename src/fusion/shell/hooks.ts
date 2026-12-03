"use client"

/**
 * Hooks that the shell components share. Pages can use them too.
 */
import { usePathname } from "next/navigation"
import { useMemo, useSyncExternalStore } from "react"

import { useActiveWallet, useIdentity, useNetWorth, useNetwork, useProfile } from "../data"
import type { Network } from "../data/types"
import { fusionEnv } from "../lib/env"
import type { IdentityState } from "../data/contracts"
import { useHideBalances } from "../data/hooks/settings"
import { MISSING, formatUsd, shortAddress } from "../lib/format"
import { useLastPair } from "../state/trade"
import { isFullScreenPath, navFor, tradePath, type NavId } from "./routes"

/** The nav item of the current path, and whether the page has no chrome. */
export function useShellRoute(): { pathname: string; nav: NavId | null; fullScreen: boolean } {
  const pathname = usePathname() ?? "/"
  return useMemo(() => ({ pathname, nav: navFor(pathname), fullScreen: isFullScreenPath(pathname) }), [pathname])
}

/** Where the Trade nav item goes: the last pair when the device has one, else `/trade` (it picks the default pair). */
export function useTradeHref(): string {
  const { pair } = useLastPair()
  return pair ? tradePath(pair.base, { quote: pair.quote }) : "/trade"
}

/** First two hex digits of an address, lower case: "8f". The top bar shows them in lower case, the mobile avatar in upper case. */
export function initialsOf(address: string | null | undefined): string {
  if (!address) return ""
  return address.replace(/^0x/i, "").slice(0, 2).toLowerCase()
}

export interface AccountSummary {
  identity: IdentityState
  loggedIn: boolean
  address: string | null
  shortAddress: string
  initials: string
  /** "$397.53", "••••" when balances are hidden, U+2013 when no price is known. */
  netWorthText: string
  netWorthLoading: boolean
}

/** The active wallet and its net worth, formatted for the top bar pill and the mobile header. */
export function useAccountSummary(): AccountSummary {
  const identity = useIdentity()
  const hide = useHideBalances()
  const worth = useNetWorth()
  const address = identity.activeAddress
  const loggedIn = identity.status === "loggedIn"
  const netWorthLoading = loggedIn && !!address && worth.isPending
  const netWorthText = hide.hidden ? "••••" : worth.data?.usd != null ? formatUsd(worth.data.usd) : MISSING
  return {
    identity,
    loggedIn,
    address,
    shortAddress: shortAddress(address),
    initials: initialsOf(address),
    netWorthText,
    netWorthLoading,
  }
}

/** Name and email for the account menu header. */
export function useAccountHeader(): { name: string; email: string | null } {
  const profile = useProfile().data
  const active = useActiveWallet().data
  return { name: profile?.displayName || active?.name || "Account", email: profile?.email ?? null }
}

/** False on the server and during hydration, true after. React re-renders at once, so there is no mismatch warning. */
export function useIsMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )
}

/**
 * The network for text and colours in the first paint. The device choice sits in localStorage, which the server cannot
 * read. Until the page has hydrated this returns the build default, then the device choice.
 */
export function useDisplayNetwork(): Network {
  const network = useNetwork()
  const mounted = useIsMounted()
  return mounted ? network : fusionEnv.NETWORK
}
