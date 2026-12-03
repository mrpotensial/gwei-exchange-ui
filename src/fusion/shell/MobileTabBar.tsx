"use client"

import Link from "next/link"

import { cn } from "../lib/cn"
import { useTradeSection } from "../state/trade"
import { IconTabLend, IconTabMarkets, IconTabPortfolio, IconTabTrade } from "../ui"
import { useShellRoute, useTradeHref } from "./hooks"
import { mobileTabFor, TAB_ITEMS, type NavId } from "./routes"

const ICONS: Record<NavId, typeof IconTabTrade> = {
  trade: IconTabTrade,
  markets: IconTabMarkets,
  lend: IconTabLend,
  portfolio: IconTabPortfolio,
  faucet: IconTabLend,
}

/**
 * Mobile tab bar: Trade, Markets, Lend, Portfolio (owner pick 28 Nov 2026, "2 + old").
 * A small see-through glass pill, centred, 14px above the bottom edge, about 46px high. Icons only; the selected
 * item becomes a compact amber pill that shows its name. Inactive names stay available to screen readers.
 * Selecting the active Trade item cycles Trade, Transactions and Tables through the trade section store.
 * Hidden from 1024px.
 */
export function MobileTabBar() {
  const { pathname } = useShellRoute()
  const nav = mobileTabFor(pathname)
  const tradeHref = useTradeHref()
  const { cycle } = useTradeSection()
  return (
    <div className="lg:hidden">
      <nav
        aria-label="Primary"
        className="fu-pill-bar absolute left-1/2 z-[2] box-border flex -translate-x-1/2 gap-0.5 rounded-full p-1"
        style={{ bottom: "calc(14px + env(safe-area-inset-bottom))" }}
      >
        {TAB_ITEMS.map((item) => {
          const Icon = ICONS[item.id]
          const active = nav === item.id
          const isTrade = item.id === "trade"
          return (
            <Link
              key={item.id}
              href={isTrade ? tradeHref : item.href}
              aria-current={active ? "page" : undefined}
              onClick={(e) => {
                // Tapping the active Trade item stays on the page and moves to the next section.
                if (isTrade && active && pathname.startsWith("/trade/")) {
                  e.preventDefault()
                  cycle()
                }
              }}
              className={cn(
                "flex h-9 min-w-[44px] items-center justify-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold leading-4",
                active ? "bg-fu-amber text-fu-ink" : "text-[rgba(255,255,255,0.72)]"
              )}
            >
              <Icon size={17} />
              <span className={active ? undefined : "sr-only"}>{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
