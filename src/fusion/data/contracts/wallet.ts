/**
 * `wallet` service: the wallets of the account (Main, sub wallets, imported), the active wallet, rename, export, import.
 *
 * Wallet model (BUILD-CONTEXT section 10): sub wallets are accounts of the Main Turnkey wallet, so one seed phrase restores Main
 * and every sub wallet. An imported wallet is its own Turnkey wallet. Names live in a device store now
 * (`STORAGE_KEYS.walletNames`, counts as live) and move to the backend later: see `rename` below.
 *
 * Signing authority is per session: a sub wallet is only another `walletAccount` passed to `signTransaction`.
 * Switching the active wallet needs no new session and no prompt.
 *
 * Build the live adapter on Turnkey headless core methods (`createWalletAccounts`, `fetchWallets`, `exportWallet`, ...), not on the
 * `handle*` helpers: those open Turnkey's own modal and its CSS cannot load in this Tailwind v3 app (TURNKEY.md section 4.5).
 */
import { z } from "zod"

import type { Address, Unsubscribe } from "../types"
import { ServiceError, addressSchema } from "../types"
import { WALLET_NAME_MAX, WALLET_NAME_MIN } from "../../lib/constants"
import type { ServiceFactory } from "./context"

export const walletKindSchema = z.enum(["main", "sub", "imported"])
export type WalletKind = z.infer<typeof walletKindSchema>

export const walletInfoSchema = z.object({
  /** The wallet address is its id. Lists show `name`. The top bar shows the active wallet ADDRESS. */
  address: addressSchema,
  name: z.string(),
  kind: walletKindSchema,
  /** The Turnkey wallet id. Sub wallets share the Main wallet id. */
  walletId: z.string(),
  /** BIP-32 account index (`m/44'/60'/0'/0/{index}`). `null` for an imported wallet. */
  index: z.number().int().nullable(),
})
export type WalletInfo = z.infer<typeof walletInfoSchema>

/** What the adapter needs from a Turnkey wallet. Structural, so this file has no Turnkey import. */
export interface RawTurnkeyWallet {
  walletId: string
  walletName: string
  imported: boolean
  /** ISO or seconds string. Used to find the oldest wallet. */
  createdAt?: string | { seconds?: string } | null
  accounts: { address: string; path?: string; addressFormat?: string; createdAt?: string | { seconds?: string } | null }[]
}

function createdAtSeconds(value: RawTurnkeyWallet["createdAt"]): number {
  if (!value) return 0
  if (typeof value === "string") {
    const n = Number(value)
    return Number.isFinite(n) ? n : Date.parse(value) / 1000 || 0
  }
  return Number(value.seconds ?? 0) || 0
}

function pathIndex(path?: string): number | null {
  if (!path) return null
  const m = /\/(\d+)$/.exec(path)
  return m ? Number(m[1]) : null
}

/**
 * Turn Turnkey wallets into `WalletInfo[]`. Pure. Used by `ServicesProvider` (identity) and the live and mock adapters.
 * - Main: the first Ethereum account (lowest index) of the oldest non-imported wallet.
 * - Sub: every other Ethereum account of non-imported wallets.
 * - Imported: the first Ethereum account of each imported wallet.
 * - `names` is the device store, keyed by lower-case address. Default names: "Main wallet", "Wallet 2", "Wallet 3", "Imported wallet".
 * - Order: Main, subs by index, imported by creation time.
 * `walletName` from Turnkey is not used: every existing wallet is called "Gwei Exchange Wallet".
 */
export function classifyWallets(wallets: readonly RawTurnkeyWallet[], names: Readonly<Record<string, string>> = {}): WalletInfo[] {
  const embedded = wallets
    .filter((w) => !w.imported)
    .sort((a, b) => createdAtSeconds(a.createdAt) - createdAtSeconds(b.createdAt))
  const imported = wallets.filter((w) => w.imported).sort((a, b) => createdAtSeconds(a.createdAt) - createdAtSeconds(b.createdAt))
  const ethereum = (w: RawTurnkeyWallet) =>
    w.accounts
      .filter((a) => /^0x[a-fA-F0-9]{40}$/.test(a.address) && (!a.addressFormat || a.addressFormat.includes("ETHEREUM")))
      .map((a, i) => ({ address: a.address as Address, index: pathIndex(a.path) ?? i }))
      .sort((a, b) => a.index - b.index)

  const result: WalletInfo[] = []
  const nameFor = (address: string, fallback: string) => names[address.toLowerCase()] ?? fallback
  let subCount = 0

  embedded.forEach((wallet, walletIdx) => {
    ethereum(wallet).forEach((account, accountIdx) => {
      const isMain = walletIdx === 0 && accountIdx === 0
      if (isMain) {
        result.push({ address: account.address, name: nameFor(account.address, "Main wallet"), kind: "main", walletId: wallet.walletId, index: account.index })
      } else {
        subCount += 1
        result.push({ address: account.address, name: nameFor(account.address, `Wallet ${subCount + 1}`), kind: "sub", walletId: wallet.walletId, index: account.index })
      }
    })
  })
  imported.forEach((wallet) => {
    const first = ethereum(wallet)[0]
    if (first) result.push({ address: first.address, name: nameFor(first.address, "Imported wallet"), kind: "imported", walletId: wallet.walletId, index: null })
  })
  return result
}

/**
 * Validate a wallet name. Rules: 1 to 24 characters after trim, unique among the account's wallets (case-insensitive).
 * `ownAddress` is the wallet being renamed (its current name does not count as a duplicate). Pure.
 * Returns `null` when valid, else the error code the UI maps to copy.
 */
export function validateWalletName(name: string, wallets: readonly Pick<WalletInfo, "address" | "name">[], ownAddress?: string): "name_invalid" | "name_taken" | null {
  const trimmed = name.trim()
  if (trimmed.length < WALLET_NAME_MIN || trimmed.length > WALLET_NAME_MAX) return "name_invalid"
  const taken = wallets.some((w) => w.address.toLowerCase() !== (ownAddress ?? "").toLowerCase() && w.name.trim().toLowerCase() === trimmed.toLowerCase())
  return taken ? "name_taken" : null
}

export function assertWalletName(name: string, wallets: readonly Pick<WalletInfo, "address" | "name">[], ownAddress?: string): string {
  const err = validateWalletName(name, wallets, ownAddress)
  if (err === "name_invalid") throw new ServiceError("name_invalid", `A wallet name has ${WALLET_NAME_MIN} to ${WALLET_NAME_MAX} characters.`)
  if (err === "name_taken") throw new ServiceError("name_taken", "Another wallet has this name.")
  return name.trim()
}

export type SecretKind = "seed" | "key"

export interface ExportRequest {
  /** "seed": the seed phrase of the wallet that holds `address`. "key": the private key of that one account. */
  kind: SecretKind
  address: Address
  /** The element that holds the Turnkey secure frame. The secret shows only inside it. Never log it, never put it in React state. */
  container: HTMLElement
}

export interface SecretSession {
  /** Clears the secure frame. Call it on Done, Cancel and unmount. */
  close(): void
}

export interface ImportRequest {
  container: HTMLElement
  /** Wallet name. Default "Imported wallet". */
  name?: string
}

export interface ImportSession {
  /** Reads the secret from the frame, imports an Ethereum-only wallet and returns it. Errors: `invalid_secret`. */
  submit(): Promise<WalletInfo>
  close(): void
}

export interface WalletService {
  /**
   * All wallets of the account. Empty when logged out.
   * Live source: `useTurnkey().wallets` through `classifyWallets` and the device name store (`ctx.turnkey()`).
   */
  list(): Promise<WalletInfo[]>

  /** The active wallet. Live source: device store `STORAGE_KEYS.activeWallet` (address), else Main. */
  getActive(): Promise<WalletInfo | null>

  /**
   * Make a wallet active. Writes the device store and `ctx.identity.set({ activeAddress })`. No prompt, no session change.
   * Errors: `not_found`.
   */
  setActive(address: Address): Promise<WalletInfo>

  /**
   * Create a sub wallet ("New wallet") and make it active.
   * Live source: Turnkey `createWalletAccounts({ walletId: <Main wallet id>, accounts: [eth at next index] })`, then `refreshWallets()`.
   * The next index is max existing index + 1, not `accounts.length`. Always target the Main wallet, not the selected one.
   * Errors: `unauthenticated`, `unavailable`.
   */
  create(opts?: { name?: string }): Promise<WalletInfo>

  /**
   * Rename. Only in Settings. 1 to 24 characters, unique, not the Main wallet. Never changes the active wallet.
   * Live source: device store `STORAGE_KEYS.walletNames` (counts as live).
   * Endpoint needed (to share names across devices): `PUT /api/user/wallets/{address}/name` with `{ name }`, authenticated with
   * the Turnkey session JWT (`Authorization: Bearer`), keyed by the account key. Names unique per account, enforced on the server too.
   * Errors: `name_invalid`, `name_taken`, `invalid_input` (Main wallet), `not_found`.
   */
  rename(address: Address, name: string): Promise<WalletInfo>

  /**
   * Show a secret inside the Turnkey secure frame (seed phrase or private key).
   * Live source: `IframeStamper` from `@turnkey/sdk-browser` at `https://export.turnkey.com` plus Turnkey `exportWallet` or
   * `exportWalletAccount`. Pass `stampWith: StamperType.Passkey` when the user has a passkey.
   * Errors: `unauthenticated`, `unavailable`.
   */
  exportSecret(request: ExportRequest): Promise<SecretSession>

  /**
   * Prepare an import of a seed phrase (Ethereum account only). The secure frame loads in `container`. `submit()` finishes it.
   * Live source: `IframeStamper` at `https://import.turnkey.com`, `initImportWallet`, `importWallet`.
   * Errors: `invalid_secret`, `unavailable`.
   */
  prepareImport(request: ImportRequest): Promise<ImportSession>

  /** Fires when the wallet list or the active wallet changes. */
  subscribe(listener: () => void): Unsubscribe
}

export type WalletServiceFactory = ServiceFactory<WalletService>
