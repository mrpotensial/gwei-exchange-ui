import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"

import { SettingsPage } from "@/fusion/sections/settings"
import { SETTINGS_SECTIONS } from "@/fusion/shell/routes"

export const metadata: Metadata = { title: "Settings" }

/** Mobile sections of Settings. Any other value is not found. */
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  if (!(SETTINGS_SECTIONS as readonly string[]).includes(section)) notFound()
  return <Suspense fallback={null}><SettingsPage section={section} /></Suspense>
}
