/**
 * Live `wallet` adapter. Contract: ../contracts/wallet.ts.
 *
 * Wallet model: sub wallets are accounts of the Main Turnkey wallet (one seed phrase restores Main and every sub wallet).
 * An imported wallet is its own Turnkey wallet. `classifyWallets` (the contract file) turns `useTurnkey().wallets` into
 * Main, sub and imported wallets. Names live on the device (`STORAGE_KEYS.walletNames`).
 *
 * Built on headless core methods: `createWalletAccounts`, `refreshWallets`, `exportWallet`, `exportWalletAccount`, `importWallet`,
 * `httpClient.initImportWallet`, and `IframeStamper` from `@turnkey/sdk-browser` (loaded on demand) for the secure frames.
 * No kit modal. No parent org API key. No server action.
 *
 * Signing authority is per session: a wallet is only another `walletAccount` passed to `signTransaction`, so `setActive` needs no
 * prompt. Export fixes a v1 bug: a private key export uses the ADDRESS (`exportWalletAccount`), not `privateKeyId`.
 */
import { StamperType } from "@turnkey/react-wallet-kit"

import {
  isAuthenticated,
  isClientReady,
  mapTurnkeyError,
  readActiveAddress,
  readWalletNames,
  waitFor,
  writeActiveAddress,
  writeWalletName,
} from "../chain/turnkey"
import type { AdapterContext, ExportRequest, ImportRequest, ImportSession, RawTurnkeyWallet, SecretSession, WalletInfo, WalletService } from "../contracts"
import { assertWalletName, classifyWallets } from "../contracts/wallet"
import { assertNoPlanRunning } from "../../state/plans"
import { ServiceError, sameAddress, type Address } from "../types"

const EXPORT_IFRAME_URL = "https://export.turnkey.com"
const IMPORT_IFRAME_URL = "https://import.turnkey.com"

/**
 * Stamp an export with the user's passkey when the user has one. A script that holds the session key then cannot export silently.
 * Set it to `false` to export with the session key only. Docs: docs/frontend/05-turnkey.md, "Security rules".
 */
const EXPORT_STAMP_WITH_PASSKEY = true

/** Styles for the text inside the secure frame (Turnkey allows a short list of properties). Colours are the Fusion tokens. */
const FRAME_STYLES = { fontSize: "14px", color: "#f5f5f7", backgroundColor: "#1a1b24", padding: "12px", borderRadius: "10px" } as const

export function createLiveWalletService(ctx: AdapterContext): WalletService {
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  function requireSession() {
    const tk = ctx.turnkey()
    if (!isClientReady(tk) || !isAuthenticated(tk)) throw new ServiceError("unauthenticated", "Log in to continue.")
    return tk
  }

  function raw(): RawTurnkeyWallet[] {
    const tk = ctx.turnkey()
    if (!isAuthenticated(tk)) return []
    return tk.wallets.filter((w) => "accounts" in w) as unknown as RawTurnkeyWallet[]
  }

  const infoList = (): WalletInfo[] => classifyWallets(raw(), readWalletNames())
  const mainOf = (list: readonly WalletInfo[]) => list.find((w) => w.kind === "main") ?? null

  function activeOf(list: readonly WalletInfo[]): WalletInfo | null {
    const main = mainOf(list)
    const stored = readActiveAddress(main?.address ?? null)
    return list.find((w) => stored && sameAddress(w.address, stored)) ?? main ?? list[0] ?? null
  }

  /** A name that no other wallet of the account has. `base` first, then `base 2`, `base 3`. */
  function uniqueName(base: string, list: readonly WalletInfo[]): string {
    const taken = new Set(list.map((w) => w.name.trim().toLowerCase()))
    if (!taken.has(base.toLowerCase())) return base
    for (let n = 2; n < 1000; n += 1) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`
    return `${base} ${Date.now()}`
  }

  const service: WalletService = {
    async list() {
      return infoList()
    },

    async getActive() {
      return activeOf(infoList())
    },

    async setActive(address: Address) {
      assertNoPlanRunning("switch wallet")
      const list = infoList()
      const target = list.find((w) => sameAddress(w.address, address))
      if (!target) throw new ServiceError("not_found", "This wallet is not in the account.", { retryable: false })
      writeActiveAddress(mainOf(list)?.address ?? null, target.address)
      ctx.identity.set({ activeAddress: target.address })
      emit()
      return target
    },

    async create(opts) {
      assertNoPlanRunning("create a wallet")
      const tk = requireSession()
      const before = infoList()
      const main = mainOf(before)
      if (!main) throw new ServiceError("unavailable", "The main wallet is not loaded yet.", { retryable: true })
      const chosen = opts?.name !== undefined ? assertWalletName(opts.name, before) : uniqueName(`Wallet ${before.length + 1}`, before)
      // Always the Main wallet. The next index is the highest existing index plus one, not the number of accounts.
      const indexes = before.filter((w) => w.walletId === main.walletId && w.index !== null).map((w) => w.index as number)
      const next = (indexes.length ? Math.max(...indexes) : 0) + 1

      let created: string | undefined
      try {
        const addresses = await tk.createWalletAccounts({
          walletId: main.walletId,
          accounts: [{ curve: "CURVE_SECP256K1", pathFormat: "PATH_FORMAT_BIP32", path: `m/44'/60'/0'/0/${next}`, addressFormat: "ADDRESS_FORMAT_ETHEREUM" }],
        })
        created = addresses[0]
        await tk.refreshWallets()
      } catch (error) {
        throw mapTurnkeyError(error, "wallet")
      }
      let info: WalletInfo
      try {
        info = await waitFor(
          ctx,
          () => infoList().find((w) => (created ? sameAddress(w.address, created) : w.index === next && w.walletId === main.walletId)) ?? null,
          10_000,
        )
      } catch {
        throw new ServiceError("unavailable", "The new wallet is not in the list yet. Reload to see it.", { retryable: true })
      }
      writeWalletName(info.address, chosen)
      await service.setActive(info.address)
      return { ...info, name: chosen }
    },

    async rename(address: Address, name: string) {
      const list = infoList()
      const target = list.find((w) => sameAddress(w.address, address))
      if (!target) throw new ServiceError("not_found", "This wallet is not in the account.", { retryable: false })
      if (target.kind === "main") throw new ServiceError("invalid_input", "The main wallet cannot be renamed.", { retryable: false })
      const clean = assertWalletName(name, list, target.address)
      // Device store now. Endpoint needed for names across devices: `PUT /api/user/wallets/{address}/name` (see the contract).
      writeWalletName(target.address, clean)
      emit()
      return { ...target, name: clean }
    },

    async exportSecret(request: ExportRequest): Promise<SecretSession> {
      const tk = requireSession()
      const orgId = tk.session?.organizationId
      if (!orgId) throw new ServiceError("unauthenticated", "Log in to continue.")
      const wallet = raw().find((w) => w.accounts.some((a) => sameAddress(a.address, request.address)))
      const account = wallet?.accounts.find((a) => sameAddress(a.address, request.address))
      if (!wallet || !account) throw new ServiceError("not_found", "This wallet is not in the account.", { retryable: false })

      const stampWith = EXPORT_STAMP_WITH_PASSKEY && (tk.user?.authenticators?.length ?? 0) > 0 ? StamperType.Passkey : undefined
      const { IframeStamper } = await import("@turnkey/sdk-browser")
      const stamper = new IframeStamper({
        iframeUrl: EXPORT_IFRAME_URL,
        iframeElementId: `fusion-export-frame-${Date.now().toString(36)}`,
        iframeContainer: request.container,
      })
      try {
        const targetPublicKey = await stamper.init()
        await stamper.applySettings({ styles: FRAME_STYLES }).catch(() => undefined)
        if (request.kind === "seed") {
          const bundle = await tk.exportWallet({ walletId: wallet.walletId, targetPublicKey, stampWith })
          await stamper.injectWalletExportBundle(bundle, orgId)
        } else {
          // The key of ONE account, found by its address. `privateKeyId` is for imported private keys, not for wallet accounts.
          const bundle = await tk.exportWalletAccount({ address: account.address, targetPublicKey, stampWith })
          await stamper.injectKeyExportBundle(bundle, orgId, undefined, account.address)
        }
      } catch (error) {
        stamper.clear()
        throw mapTurnkeyError(error, "export")
      }
      return {
        close() {
          stamper.clear()
        },
      }
    },

    async prepareImport(request: ImportRequest): Promise<ImportSession> {
      requireSession()
      const { IframeStamper } = await import("@turnkey/sdk-browser")
      const stamper = new IframeStamper({
        iframeUrl: IMPORT_IFRAME_URL,
        iframeElementId: `fusion-import-frame-${Date.now().toString(36)}`,
        iframeContainer: request.container,
        clearClipboardOnPaste: true,
      })
      try {
        await stamper.init()
        await stamper.applySettings({ styles: FRAME_STYLES }).catch(() => undefined)
      } catch (error) {
        stamper.clear()
        throw mapTurnkeyError(error, "import")
      }

      return {
        async submit() {
          const tk = requireSession()
          const orgId = tk.session?.organizationId
          const userId = tk.session?.userId ?? tk.user?.userId
          if (!orgId || !userId || !tk.httpClient) throw new ServiceError("unauthenticated", "Log in to continue.")
          const before = infoList()
          const chosen = request.name !== undefined && request.name.trim() ? assertWalletName(request.name, before) : uniqueName("Imported wallet", before)

          let walletId: string
          try {
            const init = await tk.httpClient.initImportWallet({ organizationId: orgId, userId })
            if (!init?.importBundle) throw new ServiceError("unavailable", "Could not start the import.", { retryable: true })
            if (!(await stamper.injectImportBundle(init.importBundle, orgId, userId))) throw new ServiceError("unavailable", "Could not start the import.", { retryable: true })
            let encryptedBundle: string
            try {
              encryptedBundle = await stamper.extractWalletEncryptedBundle()
            } catch (cause) {
              // The frame refuses an empty or malformed phrase.
              throw new ServiceError("invalid_secret", "That phrase or key is not valid.", { cause, retryable: false })
            }
            if (!encryptedBundle || !encryptedBundle.trim()) throw new ServiceError("invalid_secret", "That phrase or key is not valid.", { retryable: false })
            // Ethereum account only. The default would add a Solana account that Gwei does not use.
            walletId = await tk.importWallet({
              walletName: `Imported ${Date.now().toString(36)}`,
              encryptedBundle,
              accounts: [{ curve: "CURVE_SECP256K1", pathFormat: "PATH_FORMAT_BIP32", path: "m/44'/60'/0'/0/0", addressFormat: "ADDRESS_FORMAT_ETHEREUM" }],
            })
          } catch (error) {
            throw mapTurnkeyError(error, "import")
          }
          let info: WalletInfo
          try {
            info = await waitFor(ctx, () => infoList().find((w) => w.kind === "imported" && w.walletId === walletId) ?? null, 10_000)
          } catch {
            throw new ServiceError("unavailable", "The wallet is not in the list yet. Reload to see it.", { retryable: true })
          }
          writeWalletName(info.address, chosen)
          emit()
          return { ...info, name: chosen }
        },
        close() {
          stamper.clear()
        },
      }
    },

    subscribe(listener) {
      listeners.add(listener)
      const off = ctx.onTurnkeyChange(listener)
      return () => {
        listeners.delete(listener)
        off()
      }
    },
  }

  return service
}
