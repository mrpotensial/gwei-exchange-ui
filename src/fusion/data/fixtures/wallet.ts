/**
 * Wallet fixtures (mock mode only). The addresses are the ones on the boards (design-v2/docs/09-account.md, 10-global.md):
 * Main wallet 0x8f3a…41c2, Wallet 2 0x5d0c…a7e3, Wallet 3 0x2b91…e07d, Imported wallet 0x51ac…9e07.
 * Live mode never reads this file.
 */
import type { WalletInfo } from "../contracts/wallet"
import { createMockStore, dataParts, type MockStore } from "../mock/_infra"
import type { Address } from "../types"

export const MOCK_MAIN_ADDRESS: Address = "0x8f3aa4c123b1612dd272d1371c17149d439541c2"
export const MOCK_WALLET_2_ADDRESS: Address = "0x5d0c36b3216fdaeeb975729fae923d5a4fd1a7e3"
export const MOCK_WALLET_3_ADDRESS: Address = "0x2b912aabfe228f219e9cb0eb53f16947ccf2e07d"
export const MOCK_IMPORTED_ADDRESS: Address = "0x51ac5ec84d8dbc74254770f58904dba41ecc9e07"

const MAIN_WALLET_ID = "mock-wallet-main"

export const MOCK_MAIN: WalletInfo = { address: MOCK_MAIN_ADDRESS, name: "Main wallet", kind: "main", walletId: MAIN_WALLET_ID, index: 0 }
export const MOCK_WALLET_2: WalletInfo = { address: MOCK_WALLET_2_ADDRESS, name: "Wallet 2", kind: "sub", walletId: MAIN_WALLET_ID, index: 1 }
export const MOCK_WALLET_3: WalletInfo = { address: MOCK_WALLET_3_ADDRESS, name: "Wallet 3", kind: "sub", walletId: MAIN_WALLET_ID, index: 2 }
export const MOCK_IMPORTED: WalletInfo = { address: MOCK_IMPORTED_ADDRESS, name: "Imported wallet", kind: "imported", walletId: "mock-wallet-imported", index: null }

/**
 * The wallet lists of the wallet scenarios. `default` is the Settings and account menu default on the boards: Main wallet and Wallet 2.
 * (The catalogue lists 3 wallets for `default`. The boards show 2 and add Wallet 3 with `menu: created`. The boards win.)
 */
export const MOCK_WALLET_LISTS = {
  default: [MOCK_MAIN, MOCK_WALLET_2],
  one: [MOCK_MAIN],
  three: [MOCK_MAIN, MOCK_WALLET_2, MOCK_WALLET_3],
  imported: [MOCK_MAIN, MOCK_WALLET_2, MOCK_IMPORTED],
} as const satisfies Record<string, readonly WalletInfo[]>

export type MockWalletListName = keyof typeof MOCK_WALLET_LISTS

/** Net worth the boards show next to each wallet. The wallet service does not return it: the portfolio mock may use it. */
export const MOCK_WALLET_NET_WORTH_USD: Record<string, string> = {
  [MOCK_MAIN_ADDRESS]: "397.53",
  [MOCK_WALLET_2_ADDRESS]: "0.00",
  [MOCK_WALLET_3_ADDRESS]: "0.00",
  [MOCK_IMPORTED_ADDRESS]: "0.00",
}

// ---------------------------------------------------------------------------------------------------------------
// Scenario and state
// ---------------------------------------------------------------------------------------------------------------
/** "wrong-code", "wrongCode" and "wrong_code" are one flag: `wrongcode`. */
export function normFlag(part: string): string {
  return part.toLowerCase().replace(/[^a-z0-9]/g, "")
}

/** The data parts of a service scenario as normalised flags. "default" is not a flag: the default scenario has none. */
export function scenarioFlags(service: "auth" | "wallet" | "passkey"): Set<string> {
  return new Set(dataParts(service).map(normFlag).filter((flag) => flag !== "default"))
}

export interface MockWalletState {
  wallets: WalletInfo[]
  activeAddress: Address
  /** Lower-case address to name. */
  names: Record<string, string>
}

/**
 * The mock wallet store. Created at the first call, not at module load (the scenario comes from localStorage).
 * Scenarios (service `wallet`): `default`, `one`, `three` (also `created`), `imported`, `wallet2active`, `renamed`,
 * `switching` (setActive takes 1.2 s), `creating` (create takes 1.5 s), `listloading` (only list() waits 6 s), `import-invalid`, `loading`, `error`.
 * With no wallet scenario, a new user (auth scenario `newUser`) has one wallet.
 */
export function mockWalletStore(): MockStore<MockWalletState> {
  return createMockStore<MockWalletState>("wallet.state", () => {
    const flags = scenarioFlags("wallet")
    const authFlags = scenarioFlags("auth")
    let list: readonly WalletInfo[] = MOCK_WALLET_LISTS.default
    if (flags.has("one") || (!flags.size && authFlags.has("newuser"))) list = MOCK_WALLET_LISTS.one
    else if (flags.has("three") || flags.has("created")) list = MOCK_WALLET_LISTS.three
    else if (flags.has("imported")) list = MOCK_WALLET_LISTS.imported
    const names: Record<string, string> = {}
    if (flags.has("renamed")) names[MOCK_WALLET_2_ADDRESS.toLowerCase()] = "Trading"
    const wallets = list.map((w) => ({ ...w }))
    const active = flags.has("wallet2active") && wallets.length > 1 ? MOCK_WALLET_2_ADDRESS : MOCK_MAIN_ADDRESS
    return { wallets, activeAddress: active, names }
  })
}
