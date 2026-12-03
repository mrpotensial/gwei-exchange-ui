/**
 * Route facts that the shell needs: the nav items, which one is active, which paths have no chrome.
 */

export type NavId = "trade" | "markets" | "lend" | "portfolio" | "faucet"

export interface NavItem {
  id: NavId
  label: string
  /** Route that the item opens. Trade opens the last pair (see `useTradeHref`). */
  href: string
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: "trade", label: "Trade", href: "/trade" },
  { id: "markets", label: "Markets", href: "/markets" },
  { id: "lend", label: "Lend", href: "/lend" },
  { id: "portfolio", label: "Portfolio", href: "/portfolio" },
  { id: "faucet", label: "Faucet", href: "/faucet" },
]

/** The mobile tab bar has four tabs. There is no Faucet tab. */
export const TAB_ITEMS: readonly NavItem[] = NAV_ITEMS.filter((n) => n.id !== "faucet")

/** The nav item that a path belongs to. `null` for Settings, the error pages and everything else. */
export function navFor(pathname: string): NavId | null {
  if (pathname === "/trade" || pathname.startsWith("/trade/")) return "trade"
  if (pathname === "/markets" || pathname.startsWith("/markets/")) return "markets"
  if (pathname === "/lend" || pathname.startsWith("/lend/")) return "lend"
  if (pathname === "/portfolio" || pathname.startsWith("/portfolio/")) return "portfolio"
  if (pathname === "/faucet" || pathname.startsWith("/faucet/")) return "faucet"
  return null
}

/**
 * The mobile tab bar item that a path marks. The mobile boards mark Portfolio on every Settings view and Lend on the Faucet
 * (the Faucet has no tab of its own). The desktop top bar marks nothing on Settings, so it keeps using `navFor`.
 */
export function mobileTabFor(pathname: string): NavId | null {
  if (pathname === "/settings" || pathname.startsWith("/settings/")) return "portfolio"
  const nav = navFor(pathname)
  return nav === "faucet" ? "lend" : nav
}

export function isTradePath(pathname: string): boolean {
  return navFor(pathname) === "trade"
}

/** `/auth/return` is a full screen: no top bar, no status bar, no tab bar. */
export function isFullScreenPath(pathname: string): boolean {
  return pathname === "/auth/return" || pathname.startsWith("/auth/return/")
}

/** `/dev/*` pages (the ui kit) are development tools. They scroll and have no chrome. */
export function isDevPath(pathname: string): boolean {
  return pathname === "/dev" || pathname.startsWith("/dev/")
}

/**
 * The top bar "Log in" button is amber when the page has no other amber button (one amber button for each view):
 * Markets and the Lend list. Trade, Lend detail, Portfolio, Settings and Faucet already have one.
 */
export function loginIsPrimary(pathname: string): boolean {
  return pathname === "/markets" || pathname === "/lend"
}

/** Desktop toast position in px. Trade Pro and Trade Lite sit beside their ticket (DESIGN-SYSTEM 3.9). */
export function toastPosition(pathname: string, tradeView: "lite" | "pro"): { top: number; right: number } {
  if (isTradePath(pathname)) return tradeView === "lite" ? { top: 76, right: 16 } : { top: 68, right: 436 }
  return { top: 68, right: 16 }
}

/** Space that the mobile tab bar takes at the bottom: bar 46 + 14 offset + 12 gap. Scroll regions add it as bottom padding. */
export const TABBAR_SPACE = 72

/** Path of a Trade page. `quote` is the pay token of the pair when it is not the default (USDC). */
export function tradePath(base: string, opts: { quote?: string | null; view?: "lite" | "pro"; from?: string | null } = {}): string {
  const q = new URLSearchParams()
  if (opts.quote) q.set("quote", opts.quote)
  if (opts.view) q.set("view", opts.view)
  if (opts.from) q.set("from", opts.from)
  const s = q.toString()
  return `/trade/${base}${s ? `?${s}` : ""}`
}

/** Mobile sections of Settings (`/settings/[section]`). */
export const SETTINGS_SECTIONS = ["linked", "passkeys", "network", "wallet", "presets", "alerts"] as const
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

/** `decodeURIComponent` that returns the input for a malformed escape instead of throwing. */
export function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
