/**
 * Mock `wallet` adapter. Contract: ../contracts/wallet.ts. Scenarios: see `mockWalletStore` in ../fixtures/wallet.ts.
 *
 * The wallet list is empty while the mock auth store is not "loggedIn". In mock mode `ServicesProvider` reads `getActive()`
 * and listens to `subscribe()` to set the identity, so `setActive` here moves the whole app to another wallet.
 */
import type { AdapterContext, ExportRequest, ImportRequest, ImportSession, SecretSession, WalletInfo, WalletService } from "../contracts"
import { assertWalletName } from "../contracts/wallet"
import { mockAuthStore } from "../fixtures/auth"
import { MOCK_IMPORTED, MOCK_IMPORTED_ADDRESS, MOCK_WALLET_3, MOCK_WALLET_3_ADDRESS, mockWalletStore, scenarioFlags } from "../fixtures/wallet"
import { ServiceError, sameAddress, type Address } from "../types"
import { fakeAddress, mockLatency, sleep } from "./_infra"

export function createMockWalletService(ctx: AdapterContext): WalletService {
  const store = () => mockWalletStore()
  const loggedIn = () => mockAuthStore().get().status === "loggedIn"

  function named(): WalletInfo[] {
    const { wallets, names } = store().get()
    return wallets.map((w) => ({ ...w, name: names[w.address.toLowerCase()] ?? w.name }))
  }

  function activeOf(): WalletInfo | null {
    if (!loggedIn()) return null
    const list = named()
    return list.find((w) => sameAddress(w.address, store().get().activeAddress)) ?? list.find((w) => w.kind === "main") ?? null
  }

  /**
   * The mock secure frame. It fills the container, draws the lock and the caption of the boards (N-Account-Export, N-Account-Import)
   * and, for an import, holds a transparent textarea over them: typed text hides the caption. The live adapter mounts a Turnkey iframe.
   */
  function mount(container: HTMLElement, kind: "export" | "import"): HTMLElement {
    container.replaceChildren()
    const frame = document.createElement("div")
    frame.setAttribute("data-mock-secure-frame", kind)
    frame.style.cssText = "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#9C9FAC;text-align:center;font-family:inherit;font-weight:600;font-size:14px;line-height:20px;"
    const caption = document.createElement("div")
    caption.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;padding:0 16px;"
    caption.innerHTML =
      '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
    const text = document.createElement("span")
    text.textContent = kind === "import" ? "Turnkey secure frame: paste here" : "Turnkey secure frame: shown here"
    caption.appendChild(text)
    frame.appendChild(caption)
    if (kind === "import") {
      const input = document.createElement("textarea")
      input.setAttribute("aria-label", "Secure frame: paste here")
      input.setAttribute("spellcheck", "false")
      input.setAttribute("autocomplete", "off")
      input.style.cssText = "position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;padding:12px;border:0;background:transparent;color:#f5f5f7;font:14px/1.5 ui-monospace,monospace;resize:none;outline:none;"
      input.addEventListener("input", () => {
        caption.style.visibility = input.value ? "hidden" : "visible"
      })
      frame.appendChild(input)
    }
    container.appendChild(frame)
    return frame
  }

  return {
    // Scenario `listloading`: only `list()` waits 6 s while the session stays logged in (the skeleton rows of N-Global-AccountMenu "menu: loading").
    list: async () => {
      if (scenarioFlags("wallet").has("listloading")) await sleep(6000)
      return mockLatency("wallet", () => (loggedIn() ? named() : []))
    },

    getActive: () => mockLatency("wallet", () => activeOf(), { ms: 60 }),

    async setActive(address: Address) {
      await sleep(scenarioFlags("wallet").has("switching") ? 1200 : 150)
      const target = named().find((w) => sameAddress(w.address, address))
      if (!target) throw new ServiceError("not_found", "This wallet is not in the account.")
      store().set({ ...store().get(), activeAddress: target.address })
      ctx.identity.set({ activeAddress: target.address })
      return target
    },

    async create(opts) {
      if (!loggedIn()) throw new ServiceError("unauthenticated", "Log in to create a wallet.")
      await sleep(scenarioFlags("wallet").has("creating") ? 1500 : 700)
      const state = store().get()
      const existing = named()
      const defaultName = `Wallet ${existing.length + 1}`
      const name = opts?.name !== undefined ? assertWalletName(opts.name, existing) : defaultName
      const subs = state.wallets.filter((w) => w.kind !== "imported")
      const index = Math.max(...subs.map((w) => w.index ?? 0)) + 1
      const address = state.wallets.some((w) => sameAddress(w.address, MOCK_WALLET_3_ADDRESS)) ? fakeAddress() : MOCK_WALLET_3_ADDRESS
      const main = state.wallets.find((w) => w.kind === "main") ?? subs[0]
      const info: WalletInfo = { ...MOCK_WALLET_3, address, name, index, walletId: main?.walletId ?? MOCK_WALLET_3.walletId }
      store().set({ ...state, wallets: [...state.wallets, info], activeAddress: address, names: { ...state.names, [address.toLowerCase()]: name } })
      ctx.identity.set({ activeAddress: address })
      return { ...info }
    },

    async rename(address, name) {
      const list = named()
      const target = list.find((w) => sameAddress(w.address, address))
      if (!target) throw new ServiceError("not_found", "This wallet is not in the account.")
      if (target.kind === "main") throw new ServiceError("invalid_input", "The main wallet cannot be renamed.", { retryable: false })
      const clean = assertWalletName(name, list, target.address)
      await sleep(250)
      const state = store().get()
      store().set({ ...state, names: { ...state.names, [target.address.toLowerCase()]: clean } })
      return { ...target, name: clean }
    },

    async exportSecret(request: ExportRequest): Promise<SecretSession> {
      if (!loggedIn()) throw new ServiceError("unauthenticated", "Log in to export.")
      await sleep(500)
      const frame = mount(request.container, "export")
      return {
        close() {
          frame.remove()
        },
      }
    },

    async prepareImport(request: ImportRequest): Promise<ImportSession> {
      if (!loggedIn()) throw new ServiceError("unauthenticated", "Log in to import.")
      await sleep(400)
      const frame = mount(request.container, "import")
      return {
        async submit() {
          await sleep(900)
          if (scenarioFlags("wallet").has("importinvalid")) throw new ServiceError("invalid_secret", "That phrase or key is not valid.", { retryable: false })
          const state = store().get()
          const list = named()
          const base = (request.name ?? "").trim() || "Imported wallet"
          const name = request.name ? assertWalletName(base, list) : list.some((w) => w.name === base) ? `${base} ${list.filter((w) => w.kind === "imported").length + 1}` : base
          const address = state.wallets.some((w) => sameAddress(w.address, MOCK_IMPORTED_ADDRESS)) ? fakeAddress() : MOCK_IMPORTED_ADDRESS
          const info: WalletInfo = { ...MOCK_IMPORTED, address, name, walletId: `mock-wallet-imported-${state.wallets.length}` }
          store().set({ ...state, wallets: [...state.wallets, info], names: { ...state.names, [address.toLowerCase()]: name } })
          return { ...info }
        },
        close() {
          frame.remove()
        },
      }
    },

    subscribe(listener) {
      const offWallet = store().subscribe(listener)
      const offAuth = mockAuthStore().subscribe(listener)
      return () => {
        offWallet()
        offAuth()
      }
    },
  }
}
