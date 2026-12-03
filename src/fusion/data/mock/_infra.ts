/**
 * Mock infrastructure shared by every `mock/<svc>.ts` adapter.
 *
 * What a mock adapter does:
 * 1. Reads its scenario with `byScenario(service, { default: ..., empty: ..., ... })`.
 * 2. Wraps every read in `mockLatency(service, () => value)`. That gives the latency (default 250 ms) and the two standard
 *    scenarios for free: "loading" never resolves, "error" rejects with a `ServiceError`.
 * 3. Builds every write with `buildMockPlan(...)`. The plan walks its steps with delays and follows the transaction scenario.
 * 4. Keeps state that must survive across calls (a placed order, a removed alert) in `createMockStore()`.
 *
 * Scenario strings (`fusion:scenario`, JSON `{ "lend": "risk+fail-at-supply" }`):
 *   part[+part...]  A part is a data scenario or a transaction scenario. Order does not matter.
 *   Data scenarios are listed per service in design-v2/build/ctx/SERVICE-CATALOGUE.md. Standard for every service:
 *   "default" (the numbers on the boards), "loading", "error", "empty" (where the service has a list).
 *   A service can combine data scenarios, for example alerts "empty+denied". `byScenario` picks the first part it knows.
 *   Transaction scenarios (every plan): "success" (default), "fail-at-<stepId>" (the transaction reverts, the fee is spent),
 *   "error-at-<stepId>" (a network error, nothing is sent), "rejected", "rejected-at-<stepId>" (the user cancels the passkey prompt), "slow".
 *
 * The default scenario reproduces the numbers on the boards, so a screenshot can be compared with a board.
 */
import { getScenario } from "../registry"
import { fusionEnv } from "../../lib/env"
import { makePlan, type StepIO, type StepResult, type TxPlan, type TxPlanKind, type TxPlanStep, type TxStepKind } from "../steps"
import { ServiceError, type Hex, type ServiceName, type Address } from "../types"

// ---------------------------------------------------------------------------------------------------------------
// Timing
// ---------------------------------------------------------------------------------------------------------------
export const MOCK_TIMING = {
  /** Default latency of a mock read, ms. */
  latencyMs: 250,
  /** Time of the "signing" phase of a mock step. */
  signMs: 600,
  /** Time from "submitted" to "confirmed". */
  confirmMs: 900,
  /** Scenario "slow": time before the runner shows "Still confirming". */
  slowAfterMs: 1500,
  /** Scenario "slow": total time to confirm. */
  slowConfirmMs: 5000,
}

/** Change the timing, for example to 0 in a unit test. */
export function setMockTiming(patch: Partial<typeof MOCK_TIMING>): void {
  Object.assign(MOCK_TIMING, patch)
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ms <= 0) return resolve()
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"))
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(t)
      reject(new DOMException("Aborted", "AbortError"))
    }
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------------------------------------------
export type TxScenario =
  | { kind: "success" }
  | { kind: "slow" }
  | { kind: "rejected"; stepId: string | null }
  | { kind: "fail"; stepId: string }
  | { kind: "error"; stepId: string }

/** Split "risk+fail-at-supply" into ["risk", "fail-at-supply"]. */
export function scenarioParts(service: ServiceName): string[] {
  return getScenario(service)
    .split("+")
    .map((s) => s.trim())
    .filter(Boolean)
}

function parseTxPart(part: string): TxScenario | null {
  if (part === "success") return { kind: "success" }
  if (part === "slow") return { kind: "slow" }
  if (part === "rejected") return { kind: "rejected", stepId: null }
  if (part.startsWith("rejected-at-")) return { kind: "rejected", stepId: part.slice("rejected-at-".length) }
  if (part.startsWith("fail-at-")) return { kind: "fail", stepId: part.slice("fail-at-".length) }
  if (part.startsWith("error-at-")) return { kind: "error", stepId: part.slice("error-at-".length) }
  return null
}

/** The transaction scenario of a service. "success" when none is set. */
export function txScenario(service: ServiceName): TxScenario {
  for (const part of scenarioParts(service)) {
    const tx = parseTxPart(part)
    if (tx) return tx
  }
  return { kind: "success" }
}

/** The data parts of a scenario (every part that is not a transaction scenario). */
export function dataParts(service: ServiceName): string[] {
  return scenarioParts(service).filter((p) => !parseTxPart(p))
}

/** The first data part of a service scenario. "default" when none is set. */
export function dataScenario(service: ServiceName): string {
  return dataParts(service)[0] ?? "default"
}

/** `true` when the scenario of the service has this part, as a data part or a transaction part. */
export function hasScenario(service: ServiceName, name: string): boolean {
  return scenarioParts(service).includes(name)
}

/**
 * Pick the value for the current data scenario: the first data part that is a key of `table`.
 * No match falls back to `table.default` and warns in development. `table.default` is required.
 */
export function byScenario<T>(service: ServiceName, table: { default: () => T } & Record<string, () => T>): T {
  const parts = dataParts(service)
  for (const part of parts) {
    const entry = table[part]
    if (entry) return entry()
  }
  if (parts.length > 0 && !parts.includes("default") && !fusionEnv.IS_PRODUCTION && typeof console !== "undefined") {
    console.warn(`[fusion mock] ${service}: unknown scenario "${parts.join("+")}". Known: ${Object.keys(table).join(", ")}. Using "default".`)
  }
  return table.default()
}

// ---------------------------------------------------------------------------------------------------------------
// Latency and the standard scenarios
// ---------------------------------------------------------------------------------------------------------------
/**
 * Run a mock read.
 * - Waits `ms` (default `MOCK_TIMING.latencyMs`).
 * - Scenario "loading": the promise never resolves (the UI stays in its loading state).
 * - Scenario "error": rejects with `ServiceError("unavailable")` (retryable). The UI shows its error state.
 * `produce` runs after the wait, so it reads state at resolve time.
 */
export async function mockLatency<T>(service: ServiceName, produce: () => T | Promise<T>, opts: { ms?: number } = {}): Promise<T> {
  if (hasScenario(service, "loading")) return new Promise<T>(() => undefined)
  await sleep(opts.ms ?? MOCK_TIMING.latencyMs)
  if (hasScenario(service, "error")) throw new ServiceError("unavailable", "Mock scenario: error", { retryable: true })
  return produce()
}

/** Same as `mockLatency` for a write that is not a plan (a device write). Scenario "error" rejects. "loading" never resolves. */
export const mockWrite = mockLatency

// ---------------------------------------------------------------------------------------------------------------
// Fake chain data
// ---------------------------------------------------------------------------------------------------------------
function randomHex(length: number): string {
  let out = ""
  for (let i = 0; i < length; i += 1) out += Math.floor(Math.random() * 16).toString(16)
  return out
}

/** A random 32 byte transaction hash. */
export function fakeTxHash(): Hex {
  return `0x${randomHex(64)}`
}

/** A random 20 byte address. */
export function fakeAddress(): Address {
  return `0x${randomHex(40)}`
}

/** Short form used by the toasts: "0x7c1e…a94b". */
export function shortHash(hash: string): string {
  return `${hash.slice(0, 6)}…${hash.slice(-4)}`
}

// ---------------------------------------------------------------------------------------------------------------
// Mock plan runner
// ---------------------------------------------------------------------------------------------------------------
export interface MockStepSpec {
  id: string
  kind: TxStepKind
  label: string
  doneLabel: string
  failedLabel: string
  /** Leave this step out of the plan (for example the mock allowance is enough). */
  skip?: boolean
  /** The value that `StepResult.output` carries, for example `{ amountOut: "2903.70" }`. */
  output?: unknown | (() => unknown)
  /** The MON fee that a failed transaction spent. Default "0.0021". */
  feeSpent?: string
  /** Run after the step confirmed, for example to move mock balances. */
  onConfirmed?: () => void
}

export interface MockPlanInput {
  /** The service whose transaction scenario applies. */
  service: ServiceName
  kind: TxPlanKind
  title: string
  steps: MockStepSpec[]
  meta?: Record<string, unknown>
}

function mockStep(service: ServiceName, spec: MockStepSpec, firstId: string): TxPlanStep {
  return {
    id: spec.id,
    kind: spec.kind,
    label: spec.label,
    doneLabel: spec.doneLabel,
    failedLabel: spec.failedLabel,
    async execute(io: StepIO): Promise<StepResult> {
      // The scenario is read when the step runs, so a change in localStorage between plan and run still applies after a reload only.
      const scenario = txScenario(service)
      io.report("signing")
      await sleep(MOCK_TIMING.signMs, io.signal)
      if (scenario.kind === "rejected" && (scenario.stepId === null ? spec.id === firstId : scenario.stepId === spec.id)) {
        throw new ServiceError("user_rejected", "Mock scenario: signature cancelled.")
      }
      if (scenario.kind === "error" && scenario.stepId === spec.id) {
        throw new ServiceError("network", "Mock scenario: could not reach the network. Nothing was sent.", { retryable: true })
      }
      const txHash = fakeTxHash()
      io.report("submitted", txHash)
      if (scenario.kind === "slow") {
        await sleep(MOCK_TIMING.slowAfterMs, io.signal)
        io.onSlow()
        await sleep(Math.max(0, MOCK_TIMING.slowConfirmMs - MOCK_TIMING.slowAfterMs), io.signal)
      } else {
        await sleep(MOCK_TIMING.confirmMs, io.signal)
      }
      if (scenario.kind === "fail" && scenario.stepId === spec.id) {
        throw new ServiceError("reverted", "Mock scenario: the transaction reverted.", {
          detail: { feeSpent: spec.feeSpent ?? "0.0021", txHash },
        })
      }
      spec.onConfirmed?.()
      const output = typeof spec.output === "function" ? (spec.output as () => unknown)() : spec.output
      return { txHash, output }
    },
  }
}

/**
 * Build a `TxPlan` whose steps simulate signing, sending and confirming with delays.
 * It follows the transaction scenario of `input.service`: success, `fail-at-<stepId>`, `rejected`, `rejected-at-<stepId>`, `slow`.
 * `runPlan()` runs it exactly like a live plan.
 */
export function buildMockPlan(input: MockPlanInput): TxPlan {
  // A step with `skip: true` is not part of the plan, so the counter reads "1 of 2" from the start, as the boards show.
  const active = input.steps.filter((s) => !s.skip)
  const firstRunning = active[0]?.id ?? ""
  const steps = active.map((s) => mockStep(input.service, s, firstRunning))
  return makePlan({
    kind: input.kind,
    title: input.title,
    steps,
    meta: { ...input.meta, txCount: active.length, mock: true },
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Shared mock state
// ---------------------------------------------------------------------------------------------------------------
export interface MockStore<T> {
  get(): T
  set(value: T): void
  update(fn: (current: T) => T): T
  subscribe(listener: () => void): () => void
  reset(): void
}

const stores = new Map<string, MockStore<never>>()

/**
 * A named store that lives for the page life. Mock adapters of different services share it.
 * Example: `limit` and `portfolio` share "limit-orders", so a placed order shows in "in orders" and in the history.
 * `initial` runs once per store and once after `resetMockStores()`.
 */
export function createMockStore<T>(name: string, initial: () => T): MockStore<T> {
  const existing = stores.get(name)
  if (existing) return existing as unknown as MockStore<T>
  let value = initial()
  const listeners = new Set<() => void>()
  const store: MockStore<T> = {
    get: () => value,
    set(next) {
      value = next
      listeners.forEach((l) => l())
    },
    update(fn) {
      value = fn(value)
      listeners.forEach((l) => l())
      return value
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    reset() {
      value = initial()
      listeners.forEach((l) => l())
    },
  }
  stores.set(name, store as unknown as MockStore<never>)
  return store
}

/** Reset every mock store to its initial value. */
export function resetMockStores(): void {
  stores.forEach((s) => s.reset())
}
