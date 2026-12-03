"use client"

/**
 * `AlertsSettingsSection({ layout })`: the "Price alerts" section of Settings (desktop panel, mobile sub screen at `/settings/alerts`).
 * Settings mounts it only while the alerts service is on. With the service off it renders nothing as a second guard.
 */
import { isEnabled } from "@/fusion/data"
import { AlertsListPanel } from "./list"

export function AlertsSettingsSection({ layout }: { layout: "desktop" | "mobile" }) {
  if (!isEnabled("alerts")) return null
  return <AlertsListPanel layout={layout} />
}
