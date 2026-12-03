"use client"

import Link from "next/link"
import type { ReactNode } from "react"

import { openLogin } from "../state/overlays"
import { Button, IconChevronLeft, IconGear, IconWallet, Panel } from "../ui"

export interface GateProps {
  /** Page title above the block: "Portfolio". */
  title: string
  /** Block title: "Log in to view your portfolio". */
  heading: string
  /** One line under the heading. */
  description: string
  icon: ReactNode
  /** Mobile only: a back link in the header (Faucet: "Lend"). */
  back?: { href: string; label: string }
}

function DropIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5c3.5 4.2 6 7.6 6 10.5a6 6 0 0 1-12 0c0-2.9 2.5-6.3 6-10.5z" />
    </svg>
  )
}

/** The three gates of the boards (N-Global-LoggedOut-Portfolio, -Settings, -Faucet). */
export const GATES = {
  portfolio: {
    title: "Portfolio",
    heading: "Log in to view your portfolio",
    description: "Track balances, deposit and withdraw, and see your open orders.",
    icon: <IconWallet size={24} />,
  },
  settings: {
    title: "Settings",
    heading: "Log in to change your settings",
    description: "Login methods, passkeys, your wallet and trading presets.",
    icon: <IconGear size={24} />,
  },
  faucet: {
    title: "Test token faucet",
    heading: "Log in to claim test tokens",
    description: "Test tokens go straight to your Gwei wallet.",
    icon: <DropIcon />,
    back: { href: "/lend", label: "Lend" },
  },
} as const satisfies Record<string, GateProps>

export type GateName = keyof typeof GATES

/**
 * The logged-out gate: the page title, an icon, a heading, one line and the amber "Log in or sign up" button.
 * Desktop puts the block in a panel. Mobile has a 44px header and a centred block.
 * It fills the page area, so use it in place of the page body.
 */
export function Gate({ title, heading, description, icon, back, showPageHeading = true }: GateProps & { showPageHeading?: boolean }) {
  const login = () => openLogin({ reason: "gate" })
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {showPageHeading && <h1 className="sr-only">{title}</h1>}
      {/* mobile */}
      <header className="flex h-11 flex-none items-center gap-2 lg:hidden">
        {back && (
          <Link href={back.href} aria-label={`Back to ${back.label}`} className="flex h-11 items-center gap-1 rounded-fu-pill bg-fu-chip pl-2 pr-4 text-fu-15 font-semibold text-fu-text hover:bg-fu-hover">
            <IconChevronLeft size={20} />
            {back.label}
          </Link>
        )}
        <p className="m-0 text-fu-28 font-bold" aria-hidden="true">{title}</p>
      </header>

      <Panel as="section" aria-labelledby="gate-title" padding={6} className="flex min-h-0 flex-1 items-center justify-center bg-transparent p-0 lg:bg-fu-panel lg:p-6">
        <div className="flex max-w-[400px] flex-col items-center gap-5 px-2 pb-[94px] text-center lg:px-0 lg:pb-0 max-lg:w-full max-lg:max-w-none">
          <span aria-hidden="true" className="flex h-14 w-14 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
            {icon}
          </span>
          <div className="flex flex-col gap-2">
            <h2 id="gate-title" className="m-0 text-fu-22 font-bold">
              {heading}
            </h2>
            <p className="m-0 text-fu-15 text-fu-text-2 lg:text-fu-14">{description}</p>
          </div>
          <Button variant="primary" size="md" className="h-[52px] self-stretch text-fu-17 font-extrabold lg:h-10 lg:self-center lg:text-fu-14 lg:font-bold" onClick={login}>
            Log in or sign up
          </Button>
        </div>
      </Panel>
    </div>
  )
}
