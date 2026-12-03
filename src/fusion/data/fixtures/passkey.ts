/**
 * Passkey fixtures (mock mode only). Names and ages are the ones on G-Settings (design-v2/docs/09-account.md):
 * "MacBook Pro Touch ID" (3 days), "iPhone Face ID" (2 weeks), "YubiKey 5C" (1 month).
 * The catalogue lists 2 passkeys for `default`. The board shows 3. The board wins.
 */
import type { Passkey } from "../contracts/passkey"
import { createMockStore, type MockStore } from "../mock/_infra"
import { scenarioFlags } from "./wallet"

const DAY = 24 * 60 * 60 * 1000

export function mockPasskeys(now = Date.now()): Passkey[] {
  return [
    { id: "pk-1", name: "MacBook Pro Touch ID", createdAt: now - 3 * DAY },
    { id: "pk-2", name: "iPhone Face ID", createdAt: now - 14 * DAY },
    { id: "pk-3", name: "YubiKey 5C", createdAt: now - 30 * DAY },
  ]
}

/**
 * The mock passkey store. Scenarios (service `passkey`): `default` (3), `one`, `none`, `adding-waiting`, `adding-cancelled`,
 * `removing` (remove takes 2 s), `unsupported`, `loading`, `error`.
 */
export function mockPasskeyStore(): MockStore<Passkey[]> {
  return createMockStore<Passkey[]>("passkey.list", () => {
    const flags = scenarioFlags("passkey")
    const all = mockPasskeys()
    if (flags.has("none")) return []
    if (flags.has("one")) return all.slice(0, 1)
    return all
  })
}
