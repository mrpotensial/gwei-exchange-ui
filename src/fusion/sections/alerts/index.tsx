"use client"

/**
 * Price alerts (docs/frontend/14-alerts.md). The unit has no route of its own:
 *   create   `AlertBell`, the chart bell with the popover (desktop) and the sheet (mobile)       bell.tsx, panel.tsx
 *   list     `AlertsSettingsSection`, the Settings section and the mobile sub screen              settings.tsx, list.tsx
 *   fired    `AlertEventToasts`, mounted once in the shell: the fired, set and removed toasts     toasts.tsx, toast-view.tsx
 * `AlertsPanel` is the list panel for any page that wants it (it is what Settings shows).
 */
import { AlertsSettingsSection } from "./settings"

export { AlertBell } from "./bell"
export { AlertsSettingsSection } from "./settings"
export { AlertEventToasts } from "./toasts"

export function AlertsPanel({ layout = "desktop" }: { layout?: "desktop" | "mobile" }) {
  return <AlertsSettingsSection layout={layout} />
}
