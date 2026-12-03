/**
 * Development holds. Three board states last only a moment in the mock (the log out request, the network reload and the wallet list
 * read), so a verifier cannot keep them on screen. Add a part to the `system` scenario to hold one:
 *
 *   hold-logout[-ms]    "Logging out" stays for 1500 ms (or `ms`) before the request runs
 *   hold-network[-ms]   "Switching" stays for 1500 ms (or `ms`) before the network is written and the page reloads
 *   hold-wallets        the wallet list shows its loading skeleton until the part is removed
 *
 * Example: `localStorage["fusion:scenario"] = {"auth":"loggedIn","system":"hold-logout-6000"}`. A production build ignores the
 * scenario, so a hold never runs there.
 */
import { getScenario } from "../data/registry"

export type HoldName = "logout" | "network" | "wallets"

const DEFAULT_MS = 1500

/** The hold in milliseconds, or `null` when the scenario has none. `hold-wallets` has no time: it returns `Infinity`. */
export function devHold(name: HoldName): number | null {
  let scenario = ""
  try {
    scenario = getScenario("system")
  } catch {
    return null
  }
  for (const part of scenario.split("+")) {
    const m = /^hold-(logout|network|wallets)(?:-(\d+))?$/.exec(part.trim())
    if (!m || m[1] !== name) continue
    if (name === "wallets") return Infinity
    return m[2] ? Number(m[2]) : DEFAULT_MS
  }
  return null
}
