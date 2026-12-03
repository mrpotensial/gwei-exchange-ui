"use client"

/**
 * `/settings` and `/settings/[section]` (G-Settings, G-Settings-Mobile, N-Account-Export, N-Account-Import, N-Account-Passkey-Remove
 * and their mobile boards, N-Global-LoggedOut-Settings).
 *
 * Desktop (1024px and wider) is one page with every section. Mobile is a list of sections and one screen for each
 * (`linked`, `passkeys`, `network`, `wallet`, `presets`, `alerts`). On desktop `/settings/<section>` goes to `/settings#<section>`.
 * The page gates itself with `RequireSession`: with no session it shows "Log in to change your settings".
 *
 * Overlays (Export, Import, Remove passkey, Disconnect) are dialogs on desktop and sheets on mobile. They live in this section:
 * the page owns which one is open (`state.tsx`).
 */
import { useRouter } from "next/navigation"
import { useEffect } from "react"

import { isEnabled } from "@/fusion/data"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { RequireSession } from "@/fusion/shell/RequireSession"
import { DesktopSettings } from "./desktop"
import { DisconnectDialog } from "./linked"
import { MobileSettings } from "./mobile"
import { PAGE_TITLE, type SectionKey } from "./model"
import { RemovePasskeyDialog } from "./passkeys"
import { ExportDialog, ImportDialog } from "./secrets"
import { SettingsUiProvider } from "./state"

const SECTIONS: readonly SectionKey[] = ["linked", "passkeys", "network", "wallet", "presets", "alerts"]

function asSection(value: string | undefined): SectionKey | null {
  return value && (SECTIONS as readonly string[]).includes(value) ? (value as SectionKey) : null
}

function SettingsBody({ section }: { section: SectionKey | null }) {
  const desktop = useIsDesktop()
  const router = useRouter()
  const layout = desktop ? "desktop" : "mobile"
  const alertsOn = isEnabled("alerts")
  // Alerts off: there is no Price alerts screen. Desktop shows every section on one page, so a section path goes to its anchor.
  const missing = section === "alerts" && !alertsOn
  useEffect(() => {
    if (missing) router.replace("/settings")
    else if (desktop && section) router.replace(`/settings#${section}`)
  }, [desktop, section, missing, router])

  return (
    <>
      <h1 className="sr-only">{PAGE_TITLE}</h1>
      {desktop ? <DesktopSettings alertsOn={alertsOn} /> : <MobileSettings section={missing ? null : section} alertsOn={alertsOn} />}
      <ExportDialog layout={layout} />
      <ImportDialog layout={layout} />
      <RemovePasskeyDialog layout={layout} />
      <DisconnectDialog layout={layout} />
    </>
  )
}

export function SettingsPage({ section }: { section?: string }) {
  return (
    <RequireSession gate="settings">
      <SettingsUiProvider>
        <SettingsBody section={asSection(section)} />
      </SettingsUiProvider>
    </RequireSession>
  )
}
