/**
 * Settings: pure helpers and the copy of the boards (G-Settings, G-Settings-Mobile, N-Account-Export, N-Account-Import,
 * N-Account-Passkey-Remove). No React here.
 */
import type { LinkedMethods, WalletInfo } from "@/fusion/data/contracts"
import type { Network } from "@/fusion/data/types"
import { WALLET_NAME_MAX, WALLET_NAME_MIN } from "@/fusion/lib/constants"

export type Layout = "desktop" | "mobile"

/** The sections of the mobile screens, `/settings/[section]`. `alerts` shows only when the alerts service is on. */
export type SectionKey = "linked" | "passkeys" | "network" | "wallet" | "presets" | "alerts"

export const PAGE_TITLE = "Settings"
export const PAGE_LINE = "Account, wallet, sign-in methods, network and trading presets"
/** The line when the alerts section shows (N-Alerts-List). */
export const PAGE_LINE_WITH_ALERTS = "Account, sign-in, network, presets and alerts"

export const COPY_LABEL = "Copy"
export const COPIED_LABEL = "Copied"
/** The label stays "Copied" for 1.6 s (G-Settings). */
export const COPIED_MS = 1600

export const NETWORK_NOTE = "Switching networks reloads the page."
/** The note beside the header control when the Price alerts section shows (N-Alerts-List). */
export const NETWORK_STRIP_NOTE = "Switching reloads the page."

export type ProviderKey = "google" | "apple" | "email"
export const PROVIDER_ORDER: readonly ProviderKey[] = ["google", "apple", "email"]
export const PROVIDER_NAME: Record<ProviderKey, string> = { google: "Google", apple: "Apple", email: "Email" }

export const LINK_ERROR_ALREADY = "This Apple account is already linked to another Gwei account."
export const PASSKEY_NOT_ADDED = "Passkey not added. Try again."
export const RENAME_ERROR = { invalid: "Use 1 to 24 characters.", duplicate: "You already have a wallet with this name." } as const
export type RenameError = keyof typeof RENAME_ERROR

export const IMPORT_INVALID = "That phrase or key is not valid."
export const IMPORT_INTRO =
  "Paste a seed phrase or private key from another wallet. It is added as a separate wallet; this account stays. Gwei never asks for a seed phrase or private key outside this secure frame."

export type ExportKind = "seed" | "key"
export const EXPORT_KIND_LABEL: Record<ExportKind, string> = { seed: "Seed phrase", key: "Private key" }

/** "Anyone with this can take {x}. Gwei will never ask for it. Only export on a device you trust." */
export function exportWarning(kind: ExportKind): string {
  const what = kind === "seed" ? "everything in every wallet it restores" : "everything in this wallet"
  return `Anyone with this can take ${what}. Gwei will never ask for it. Only export on a device you trust.`
}

export function revealTitle(kind: ExportKind): string {
  return kind === "seed" ? "Your seed phrase" : "Your private key"
}

export function revealWarning(kind: ExportKind): string {
  return kind === "seed"
    ? "Never share your seed phrase. Anyone with it controls your funds."
    : "Never share your private key. Anyone with it controls this wallet."
}

/** The line under "Seed phrase": an imported wallet has its own seed, Main and the sub wallets share one. */
export function seedNote(active: WalletInfo | null): string {
  return active?.kind === "imported" ? "Restores this wallet." : "Restores Main wallet and every sub wallet."
}

export function keyNote(shortAddr: string): string {
  return `This wallet only: ${shortAddr}.`
}

/** "3 passkeys", "1 passkey". */
export function passkeyCount(n: number): string {
  return `${n} ${n === 1 ? "passkey" : "passkeys"}`
}

/** "Added 3 days ago", "Added 2 weeks ago", "Added 1 month ago", "Added just now". */
export function passkeyAge(createdAt: number, now: number = Date.now()): string {
  const s = Math.max(0, Math.floor((now - createdAt) / 1000))
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`
  if (s < 60) return "Added just now"
  const m = Math.floor(s / 60)
  if (m < 60) return `Added ${plural(m, "minute")}`
  const h = Math.floor(m / 60)
  if (h < 24) return `Added ${plural(h, "hour")}`
  const d = Math.floor(h / 24)
  if (d < 7) return `Added ${plural(d, "day")}`
  if (d < 30) return `Added ${plural(Math.floor(d / 7), "week")}`
  if (d < 365) return `Added ${plural(Math.floor(d / 30), "month")}`
  return `Added ${plural(Math.floor(d / 365), "year")}`
}

/** Two letters for the avatar: "zee" gives "ZE", "monad.trader" gives "MO". */
export function nameInitials(name: string | null | undefined): string {
  const t = (name ?? "").replace(/[^\p{L}\p{N}]/gu, "")
  return (t.slice(0, 2) || "?").toUpperCase()
}

/** How many sign-in methods the account has. The last one cannot be disconnected or removed. */
export function methodCount(linked: LinkedMethods): number {
  return (linked.google ? 1 : 0) + (linked.apple ? 1 : 0) + (linked.email ? 1 : 0) + linked.passkeyCount
}

export function isLinked(linked: LinkedMethods, key: ProviderKey): boolean {
  return linked[key] !== null
}

/** "2 connected" (the mobile row summary). */
export function connectedCount(linked: LinkedMethods): string {
  const n = (linked.google ? 1 : 0) + (linked.apple ? 1 : 0) + (linked.email ? 1 : 0)
  return `${n} connected`
}

export function networkName(network: Network): string {
  return network === "mainnet" ? "Monad Mainnet" : "Monad Testnet"
}

export const NETWORK_CHOICES: readonly { id: Network; name: string; chain: number }[] = [
  { id: "mainnet", name: "Monad Mainnet", chain: 143 },
  { id: "testnet", name: "Monad Testnet", chain: 10143 },
]

/** "Preset 1 active" (the mobile row summary). The tab label is always "Preset N"; the name is not used here. */
export function presetSummary(activeIndex: number): string {
  return `Preset ${activeIndex + 1} active`
}

export const WALLET_NAME_RULE = `${WALLET_NAME_MIN} to ${WALLET_NAME_MAX}`

/** The message of a service error, or a fallback. */
export function messageOf(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error && typeof (error as { message: unknown }).message === "string") {
    const m = (error as { message: string }).message
    if (m) return m
  }
  return fallback
}

/** The `code` of a service error, or "". */
export function codeOf(error: unknown): string {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string") return (error as { code: string }).code
  return ""
}
