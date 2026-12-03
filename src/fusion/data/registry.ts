/**
 * The mode registry: `live | mock | off` for each service, plus the mock scenario.
 *
 * Precedence for a mode (later wins):
 *   1. Defaults below.
 *   2. Build time: `NEXT_PUBLIC_FUSION_DATA="limit=live,alerts=mock"` (key `*` sets all services).
 *   3. Development only: localStorage `fusion:data`, JSON `{ "auth": "mock", "*": "live" }` (key `*` first, then the named keys).
 *   4. The faucet flag: `NEXT_PUBLIC_FAUCET_ENABLED=false` forces `faucet` to `off`. Nothing overrides it.
 *
 * Scenarios (development only, mock mode): localStorage `fusion:scenario`, JSON `{ "lend": "risk", "auth": "loggedIn" }`.
 * A scenario can combine a data scenario and a transaction scenario with "+": `"risk+fail-at-supply"`. See `mock/_infra.ts`.
 *
 * The registry reads everything ONCE, at first use. A production build never reads localStorage.
 * Verifiers (`design-v2/build/tools/shot_route.cjs`) set both keys through the `ls` option.
 */
import { STORAGE_KEYS } from "../lib/constants"
import { fusionEnv } from "../lib/env"
import { SERVICE_NAMES, type ServiceMode, type ServiceName } from "./types"

/**
 * Defaults:
 * - `live` where a working source exists (it may be partial: see each contract).
 * - `limit` and `alerts` have no backend: `mock` in development, `off` in a production build.
 * - `settings` and the wallet names use a device store. That counts as live.
 */
export const DEFAULT_MODES: Readonly<Record<ServiceName, ServiceMode>> = Object.freeze({
  market: "live",
  book: "live",
  swap: "live",
  limit: fusionEnv.IS_PRODUCTION ? "off" : "mock",
  lend: "live",
  portfolio: "live",
  wallet: "live",
  auth: "live",
  passkey: "live",
  watchlist: "live",
  alerts: fusionEnv.IS_PRODUCTION ? "off" : "mock",
  faucet: "live",
  settings: "live",
  system: "live",
})

const MODES: readonly ServiceMode[] = ["live", "mock", "off"]

function isMode(value: unknown): value is ServiceMode {
  return typeof value === "string" && (MODES as readonly string[]).includes(value)
}

function isService(value: string): value is ServiceName {
  return (SERVICE_NAMES as readonly string[]).includes(value)
}

/** Apply `{ "*": mode, service: mode }` onto `target`. `*` first, so a named key wins. */
function applyOverrides(target: Record<ServiceName, ServiceMode>, source: Record<string, unknown>): void {
  const star = source["*"]
  if (isMode(star)) for (const name of SERVICE_NAMES) target[name] = star
  for (const [key, value] of Object.entries(source)) {
    if (key === "*") continue
    if (isService(key) && isMode(value)) target[key] = value
  }
}

/** Parse "limit=live,alerts=mock,*=mock". Unknown names and modes are ignored. */
export function parseModeString(raw: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of raw.split(",")) {
    const [k, v] = part.split("=").map((s) => s.trim())
    if (k && v) out[k] = v
  }
  return out
}

function readJson(key: string): Record<string, unknown> | null {
  try {
    if (typeof window === "undefined") return null
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

interface Resolved {
  modes: Record<ServiceName, ServiceMode>
  scenarios: Partial<Record<ServiceName, string>>
}

let resolved: Resolved | null = null

function resolve(): Resolved {
  if (resolved) return resolved
  const modes = { ...DEFAULT_MODES } as Record<ServiceName, ServiceMode>
  const scenarios: Partial<Record<ServiceName, string>> = {}

  if (fusionEnv.FUSION_DATA) applyOverrides(modes, parseModeString(fusionEnv.FUSION_DATA))

  if (!fusionEnv.IS_PRODUCTION) {
    const devModes = readJson(STORAGE_KEYS.devData)
    if (devModes) applyOverrides(modes, devModes)
    const devScenarios = readJson(STORAGE_KEYS.devScenario)
    if (devScenarios) {
      const star = devScenarios["*"]
      for (const name of SERVICE_NAMES) {
        if (typeof star === "string" && star) scenarios[name] = star
      }
      for (const [key, value] of Object.entries(devScenarios)) {
        if (isService(key) && typeof value === "string" && value) scenarios[key] = value
      }
    }
  }

  if (!fusionEnv.FAUCET_ENABLED) modes.faucet = "off"

  resolved = { modes, scenarios }
  return resolved
}

/** The mode of a service. */
export function getMode(service: ServiceName): ServiceMode {
  return resolve().modes[service]
}

/**
 * The mock scenario of a service. Default "default". Only a mock adapter reads it.
 * Always "default" in a production build.
 */
export function getScenario(service: ServiceName): string {
  return resolve().scenarios[service] ?? "default"
}

/** `false` when the mode is `off`: hide the feature. */
export function isEnabled(service: ServiceName): boolean {
  return getMode(service) !== "off"
}

/** All modes and scenarios, for a debug panel and for docs. */
export function describeRegistry(): { modes: Record<ServiceName, ServiceMode>; scenarios: Partial<Record<ServiceName, string>> } {
  const r = resolve()
  return { modes: { ...r.modes }, scenarios: { ...r.scenarios } }
}

/** Test helper: forget the cached result so the next call reads again. */
export function resetRegistryForTests(): void {
  resolved = null
}
