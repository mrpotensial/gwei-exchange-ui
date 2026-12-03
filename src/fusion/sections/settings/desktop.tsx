"use client"

/**
 * Desktop Settings (G-Settings, 1440 x 900, also 1280 x 800): one page, three columns.
 *   column 1  profile card with the Active wallet picker, Passkeys
 *   column 2  Linked accounts, then Network, or Price alerts when the alerts service is on
 *   column 3  Trading presets
 * The page never scrolls. Only a list inside a panel scrolls.
 */
import { cn } from "@/fusion/lib/cn"
import { AlertsSettingsSection } from "../alerts/settings"
import { PresetsEditor } from "../global/presets"
import { LinkedPanel } from "./linked"
import { NetworkPanel, NetworkStrip } from "./network"
import { SectionPanel } from "./parts"
import { PasskeysPanel } from "./passkeys"
import { ProfileCard } from "./wallets"

export function PresetsPanel({ layout }: { layout: "desktop" | "mobile" }) {
  return (
    <SectionPanel id="presets" title="Trading presets" subtitle="The active preset sets the default slippage for each trade." layout={layout} className={cn(layout === "desktop" && "flex-1 overflow-y-auto")}>
      <PresetsEditor layout={layout} />
    </SectionPanel>
  )
}

export function DesktopSettings({ alertsOn }: { alertsOn: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-2">
        <div className="flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto [scrollbar-color:var(--hover)_transparent] [scrollbar-width:thin]">
          <ProfileCard layout="desktop" />
          <PasskeysPanel layout="desktop" />
        </div>
        <div className="flex min-h-0 min-w-0 flex-col gap-2">
          <LinkedPanel layout="desktop" />
          {alertsOn ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
              <NetworkStrip />
              <AlertsSettingsSection layout="desktop" />
            </div>
          ) : (
            <NetworkPanel layout="desktop" className="flex-1" />
          )}
        </div>
        <div className="flex min-h-0 min-w-0 flex-col gap-2">
          <PresetsPanel layout="desktop" />
        </div>
      </div>
    </div>
  )
}
