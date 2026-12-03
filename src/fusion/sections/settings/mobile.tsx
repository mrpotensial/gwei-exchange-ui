"use client"

/**
 * Mobile Settings (G-Settings-Mobile, 390 x 844). `/settings` is the section list under the profile card. Each row opens
 * `/settings/[section]` (`linked`, `passkeys`, `network`, `wallet`, `presets`, `alerts`). The back pill reads "Portfolio" on the list and
 * "Settings" on a section screen. Dialogs open as sheets.
 */
import Link from "next/link"
import { useEffect } from "react"

import { useAlerts, useLinkedMethods, usePasskeys, usePresets } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { TABBAR_SPACE, useNetworkSwitch } from "@/fusion/shell"
import { IconChevronLeft, IconChevronRight, Skeleton } from "@/fusion/ui"
import { AlertsSettingsSection } from "../alerts/settings"
import { PresetsPanel } from "./desktop"
import { LinkedPanel } from "./linked"
import { connectedCount, networkName, PAGE_TITLE, passkeyCount, presetSummary, type SectionKey } from "./model"
import { NetworkPanel } from "./network"
import { PasskeysPanel } from "./passkeys"
import { ProfileCard, MobileWalletBody, useWalletState } from "./wallets"
import { SectionPanel } from "./parts"
import { ExportChoicePanel } from "./secrets"
import { useSettingsUi } from "./state"

const BACK = "flex h-11 items-center gap-1 rounded-fu-pill bg-fu-chip pl-2 pr-4 text-fu-15 font-semibold text-fu-text hover:bg-fu-hover"

function Row({ href, label, summary }: { href: string; label: string; summary: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-label={typeof summary === "string" ? `${label}, ${summary}` : label}
      className="flex h-16 items-center gap-3 rounded-[16px] bg-fu-panel pl-4 pr-3 text-left text-fu-text hover:bg-fu-chip"
    >
      <span className="min-w-0 flex-1 text-fu-16 font-semibold leading-5">{label}</span>
      <span className="flex-none text-fu-15 leading-5 text-fu-text-2">{summary}</span>
      <span className="flex flex-none text-fu-text-2">
        <IconChevronRight size={20} />
      </span>
    </Link>
  )
}

/** A summary that waits for its data: the grey pill of the board (72 x 12). */
function Wait() {
  return <Skeleton w={72} h={12} />
}

function LinkedRow() {
  const q = useLinkedMethods()
  return <Row href="/settings/linked" label="Linked accounts" summary={q.data ? connectedCount(q.data) : <Wait />} />
}
function PasskeysRow() {
  const q = usePasskeys()
  return <Row href="/settings/passkeys" label="Passkeys" summary={q.data ? passkeyCount(q.data.length) : <Wait />} />
}
function NetworkRow() {
  const { network } = useNetworkSwitch()
  return <Row href="/settings/network" label="Network" summary={networkName(network)} />
}
function WalletRow() {
  const { active, multi } = useWalletState()
  return <Row href="/settings/wallet" label="Wallet" summary={multi && active ? active.name : "Import, export"} />
}
function PresetsRow() {
  const q = usePresets()
  return <Row href="/settings/presets" label="Trading presets" summary={q.data ? presetSummary(q.data.activeIndex) : <Wait />} />
}
function AlertsRow() {
  const q = useAlerts()
  const active = q.data?.summary.active
  return <Row href="/settings/alerts" label="Price alerts" summary={active === undefined ? <Wait /> : `${active} active`} />
}

function List({ alertsOn }: { alertsOn: boolean }) {
  return (
    <>
      <p className="m-0 pb-3 text-fu-28 font-bold" aria-hidden="true">{PAGE_TITLE}</p>
      <ProfileCard layout="mobile" />
      <nav aria-label="Settings sections" className="mt-2 flex flex-none flex-col gap-1 rounded-fu-panel">
        {alertsOn && <AlertsRow />}
        <LinkedRow />
        <PasskeysRow />
        <NetworkRow />
        <WalletRow />
        <PresetsRow />
      </nav>
    </>
  )
}

/** The Wallet screen: Active wallet (several wallets), Import wallet and Export wallet. */
function WalletScreen() {
  const { closeExport } = useSettingsUi()
  // Leaving the screen closes an open Export step.
  useEffect(() => closeExport, [closeExport])
  return (
    <SectionPanel id="wallet" title="Wallet" subtitle="Bring in an existing wallet or back up this one." layout="mobile">
      <MobileWalletBody exportChoice={<ExportChoicePanel />} />
    </SectionPanel>
  )
}

function Screen({ section }: { section: SectionKey }) {
  switch (section) {
    case "linked":
      return <LinkedPanel layout="mobile" />
    case "passkeys":
      return <PasskeysPanel layout="mobile" />
    case "network":
      return <NetworkPanel layout="mobile" />
    case "wallet":
      return <WalletScreen />
    case "presets":
      return <PresetsPanel layout="mobile" />
    case "alerts":
      return <AlertsSettingsSection layout="mobile" />
  }
}

export function MobileSettings({ section, alertsOn }: { section: SectionKey | null; alertsOn: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-12 flex-none items-center">
        {section ? (
          <Link href="/settings" aria-label="Back to Settings" className={BACK}>
            <IconChevronLeft size={20} />
            Settings
          </Link>
        ) : (
          <Link href="/portfolio" aria-label="Back to Portfolio" className={BACK}>
            <IconChevronLeft size={20} />
            Portfolio
          </Link>
        )}
      </header>
      <div className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto pt-2")} style={{ paddingBottom: TABBAR_SPACE + 10 }}>
        {section ? <Screen section={section} /> : <List alertsOn={alertsOn} />}
      </div>
    </div>
  )
}
