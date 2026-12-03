/**
 * Mock system adapter. Contract: ../contracts/system.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md, section "system".
 *
 * Data scenarios (combine with `+`, for example `offline+update`):
 *   default (connection live, gas 52 gwei, no install prompt, no update), reconnecting (attempt 3 of 10), offline, pwa (Chromium, can
 *   prompt), pwa-ios (iPhone Safari, cannot prompt, not installed), update (a new version waits), nogas (the gas estimate is `null`),
 *   stuck (a failing retry), loading, error.
 *
 * Actions work on the mock state: `reconnect` goes through "reconnecting" to live (back to offline when the scenario has the part `stuck`,
 * for example `offline+stuck`),
 * `promptInstall` accepts and marks the app installed, `applyUpdate` takes 1.5 s and then clears the update.
 * Explorer links come from `ctx`, as in live mode.
 */
import type { AdapterContext, ConnectionState, GasEstimate, Health, PwaState, SystemService } from "../contracts"
import { MOCK_GAS, MOCK_MAX_ATTEMPTS, MOCK_RECONNECT_ATTEMPT, MOCK_UPDATE_MS, MOCK_VERSION } from "../fixtures/system"
import { createMockStore, hasScenario, mockLatency, sleep } from "./_infra"

interface SystemMockState {
  connection: ConnectionState
  pwa: PwaState
}

function seedConnection(): ConnectionState {
  if (hasScenario("system", "offline")) return { status: "offline", attempt: null, maxAttempts: MOCK_MAX_ATTEMPTS }
  if (hasScenario("system", "reconnecting")) return { status: "reconnecting", attempt: MOCK_RECONNECT_ATTEMPT, maxAttempts: MOCK_MAX_ATTEMPTS }
  return { status: "live", attempt: null, maxAttempts: MOCK_MAX_ATTEMPTS }
}

function seedPwa(): PwaState {
  if (hasScenario("system", "pwa-ios")) return { platform: "ios", installed: false, canPrompt: false, canGuide: true, updateAvailable: hasScenario("system", "update") }
  if (hasScenario("system", "pwa")) return { platform: "chromium", installed: false, canPrompt: true, updateAvailable: hasScenario("system", "update") }
  return { platform: "other", installed: false, canPrompt: false, updateAvailable: hasScenario("system", "update") }
}

function getStore() {
  return createMockStore<SystemMockState>("system-mock", () => ({ connection: seedConnection(), pwa: seedPwa() }))
}

export function createMockSystemService(ctx: AdapterContext): SystemService {
  const connectionListeners = new Set<(state: ConnectionState) => void>()
  const pwaListeners = new Set<(state: PwaState) => void>()

  const setConnection = (connection: ConnectionState) => {
    getStore().update((s) => ({ ...s, connection }))
    connectionListeners.forEach((l) => l(connection))
  }
  const setPwa = (patch: Partial<PwaState>) => {
    const next = getStore().update((s) => ({ ...s, pwa: { ...s.pwa, ...patch } })).pwa
    pwaListeners.forEach((l) => l(next))
  }

  return {
    explorerTxUrl: (txHash) => ctx.explorerTxUrl(txHash),
    explorerAddressUrl: (address) => ctx.explorerAddressUrl(address),

    async copy(text: string): Promise<void> {
      try {
        await navigator.clipboard?.writeText(text)
      } catch {
        /* the mock never fails a copy */
      }
    },

    getConnection: () => mockLatency("system", () => getStore().get().connection, { ms: 0 }),

    subscribeConnection(listener) {
      connectionListeners.add(listener)
      return () => {
        connectionListeners.delete(listener)
      }
    },

    async reconnect(): Promise<void> {
      setConnection({ status: "reconnecting", attempt: 1, maxAttempts: MOCK_MAX_ATTEMPTS })
      await sleep(900)
      // The boards go Reconnecting then Live. The part `stuck` (for example `offline+stuck`) keeps the retry failing.
      setConnection(
        hasScenario("system", "stuck")
          ? { status: "offline", attempt: null, maxAttempts: MOCK_MAX_ATTEMPTS }
          : { status: "live", attempt: null, maxAttempts: MOCK_MAX_ATTEMPTS },
      )
    },

    getGasEstimate: () =>
      mockLatency(
        "system",
        (): GasEstimate | null =>
          hasScenario("system", "nogas")
            ? null
            : {
                gasPrice: MOCK_GAS.gasPrice,
                recommendedFee: { amount: MOCK_GAS.recommendedFee, symbol: "MON", usd: null },
                maxFee: { amount: MOCK_GAS.maxFee, symbol: "MON", usd: null },
              },
        { ms: 40 },
      ),

    getPwaState: () => mockLatency("system", () => getStore().get().pwa, { ms: 0 }),

    subscribePwa(listener) {
      pwaListeners.add(listener)
      return () => {
        pwaListeners.delete(listener)
      }
    },

    async promptInstall(): Promise<"accepted" | "dismissed"> {
      await sleep(300)
      setPwa({ installed: true, canPrompt: false, canGuide: false })
      return "accepted"
    },

    async dismissInstall(): Promise<void> {
      setPwa({ canPrompt: false, canGuide: false })
    },

    async applyUpdate(): Promise<void> {
      await sleep(MOCK_UPDATE_MS)
      setPwa({ updateAvailable: false })
    },

    async dismissUpdate(): Promise<void> {
      setPwa({ updateAvailable: false })
    },

    getHealth: () => mockLatency("system", (): Health => ({ ok: true, version: MOCK_VERSION }), { ms: 40 }),
  }
}
