/**
 * Mock `passkey` adapter. Contract: ../contracts/passkey.ts. Scenarios: see `mockPasskeyStore` in ../fixtures/passkey.ts.
 */
import type { AdapterContext, Passkey, PasskeyService } from "../contracts"
import { mockPasskeyStore } from "../fixtures/passkey"
import { mockAuthStore } from "../fixtures/auth"
import { scenarioFlags } from "../fixtures/wallet"
import { ServiceError } from "../types"
import { mockLatency, sleep } from "./_infra"

const PENDING = <T>(): Promise<T> => new Promise<T>(() => undefined)

export function createMockPasskeyService(_ctx: AdapterContext): PasskeyService {
  const store = () => mockPasskeyStore()
  const loggedIn = () => mockAuthStore().get().status === "loggedIn"
  let counter = 100

  return {
    list: () => mockLatency("passkey", () => (loggedIn() ? [...store().get()] : [])),

    async add(opts) {
      const flags = scenarioFlags("passkey")
      if (flags.has("unsupported")) throw new ServiceError("passkey_unsupported", "This browser has no passkey support.", { retryable: false })
      if (!loggedIn()) throw new ServiceError("unauthenticated", "Log in to add a passkey.")
      if (flags.has("addingwaiting")) return PENDING<Passkey>()
      await sleep(900)
      if (flags.has("addingcancelled")) throw new ServiceError("passkey_cancelled", "The passkey request was cancelled.")
      counter += 1
      const passkey: Passkey = { id: `pk-${counter}`, name: (opts?.name ?? "").trim() || "This device", createdAt: Date.now() }
      store().update((list) => [...list, passkey])
      return passkey
    },

    async remove(id) {
      const flags = scenarioFlags("passkey")
      if (!loggedIn()) throw new ServiceError("unauthenticated", "Log in to remove a passkey.")
      await sleep(flags.has("removing") ? 2000 : 400)
      const list = store().get()
      if (!list.some((p) => p.id === id)) throw new ServiceError("not_found", "This passkey does not exist.")
      if (list.length <= 1) throw new ServiceError("last_passkey", "The last passkey cannot be removed.", { retryable: false })
      store().set(list.filter((p) => p.id !== id))
    },

    isSupported: () => mockLatency("passkey", () => !scenarioFlags("passkey").has("unsupported"), { ms: 30 }),
  }
}
