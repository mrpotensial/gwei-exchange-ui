"use client"

import type { ReactNode } from "react"
import { useConnection, usePresets, useReconnect } from "../data"
import type { ConnectionState } from "../data/contracts"
import { cn } from "../lib/cn"
import { overlays } from "../state/overlays"
import { bpsToPercentText } from "../sections/global/presets"
import { StatusTicker } from "../sections/markets/ticker"
import { FaBook } from "react-icons/fa"
import { FaDiscord, FaTelegram, FaXTwitter } from "react-icons/fa6"
import { IconSliders } from "../ui"
import { SOCIAL_LINKS } from "./links"

/** "Live", "Reconnecting" or "Offline. Prices paused." with the "Reconnect" button. Prices go grey when it is not live. */
export function ConnectionStatus({ state }: { state: ConnectionState | undefined }) {
  const reconnect = useReconnect()
  if (!state) return null
  if (state.status === "live") {
    return (
      <span role="status" className="flex items-center gap-2 font-semibold text-fu-text">
        <span className="h-2 w-2 rounded-fu-round bg-fu-up" />
        Live
      </span>
    )
  }
  if (state.status === "reconnecting") {
    return (
      <span role="status" className="flex items-center gap-2 whitespace-nowrap font-semibold text-fu-text">
        <span aria-hidden="true" className="fu-spin box-border h-3 w-3 flex-none rounded-fu-round border-2 border-fu-hover" style={{ borderTopColor: "var(--text-2)" }} />
        Reconnecting
      </span>
    )
  }
  return (
    <span role="status" className="flex items-center gap-2 whitespace-nowrap font-semibold text-fu-text">
      <span aria-hidden="true" className="box-border h-2 w-2 flex-none rounded-fu-round border-[1.5px] border-fu-text-2" />
      Offline. Prices paused.
      <button
        type="button"
        onClick={() => reconnect.mutate()}
        className="-ml-1 h-6 rounded-fu-pill bg-transparent px-1 text-fu-12 font-semibold text-fu-text underline underline-offset-[3px]"
      >
        Reconnect
      </button>
    </span>
  )
}

/** The active preset's slippage, for example "Slippage 0.5%". Presets have no names on screen. A click opens the presets. */
function PresetChip() {
  const presets = usePresets().data
  if (!presets) return null
  const active = presets.presets[presets.activeIndex]
  if (!active) return null
  const slippage = `${bpsToPercentText(active.slippageBps)}%`
  return (
    <button
      type="button"
      onClick={() => overlays.open("presets", {})}
      aria-haspopup="dialog"
      aria-label={`Preset ${presets.activeIndex + 1}, slippage ${slippage}. Open trading presets`}
      className="flex h-6 flex-none items-center gap-1.5 whitespace-nowrap rounded-fu-pill bg-transparent pl-2 pr-2.5 text-fu-12 font-semibold text-fu-text hover:bg-fu-hover"
    >
      <span className="flex text-fu-text-2">
        <IconSliders size={14} />
      </span>
      Slippage {slippage}
    </button>
  )
}

/** The link icons are the ones of the v1 footer (react-icons), at 16px. */
const LINK_CLASS = "flex h-7 w-7 items-center justify-center rounded-fu-pill text-fu-text-2 hover:bg-fu-hover hover:text-fu-text"

/** One link icon. With no URL the icon still shows, but it is not a link and does nothing (see links.ts). */
function SocialLink({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  if (!href) {
    return (
      <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center text-fu-text-2">
        {icon}
      </span>
    )
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className={LINK_CLASS}>
      {icon}
    </a>
  )
}

/**
 * Desktop status bar: 32px. Connection, the trading preset chip, the ticker and the links. Hidden below 1024px
 * (mobile shows a pill above the tab bar when the connection is not live).
 */
export function StatusBar({ className }: { className?: string }) {
  const connection = useConnection().data
  const live = connection?.status === "live"
  return (
    <footer className={cn("hidden h-8 flex-none items-center justify-between gap-4 overflow-hidden pl-6 pr-4 text-fu-12 text-fu-text-2 lg:flex", className)}>
      <div className="flex min-w-0 flex-1 items-center gap-6 overflow-hidden">
        <span className="flex flex-none items-center"><ConnectionStatus state={connection} /></span>
        <PresetChip />
        <StatusTicker live={live} />
      </div>
      <div className="flex flex-none items-center gap-1">
        <SocialLink href={SOCIAL_LINKS.x} label="Gwei on X" icon={<FaXTwitter size={16} />} />
        <SocialLink href={SOCIAL_LINKS.telegram} label="Gwei on Telegram" icon={<FaTelegram size={16} />} />
        <SocialLink href={SOCIAL_LINKS.discord} label="Gwei on Discord" icon={<FaDiscord size={16} />} />
        <SocialLink href={SOCIAL_LINKS.docs} label="Gwei docs" icon={<FaBook size={16} />} />
      </div>
    </footer>
  )
}
