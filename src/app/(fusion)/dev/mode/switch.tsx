"use client"

import { useEffect } from "react"
import { useSearchParams } from "next/navigation"

/**
 * /dev/mode?preset=demo            all mock, logged in as the board account, then /markets
 * /dev/mode?preset=live            clear the overrides (live where a source exists, logged out locally), then /markets
 * /dev/mode?data={...}&scenario={...}&to=/portfolio   any mix (JSON values, as in docs/frontend/06-run-and-test.md)
 * Writes localStorage "fusion:data" and "fusion:scenario", then does a full page load so the registry reads them.
 */
const PRESETS: Record<string, { data: string | null; scenario: string | null }> = {
  demo: { data: JSON.stringify({ "*": "mock" }), scenario: JSON.stringify({ auth: "loggedIn" }) },
  "demo-out": { data: JSON.stringify({ "*": "mock" }), scenario: JSON.stringify({ auth: "loggedOut" }) },
  live: { data: null, scenario: null },
}

export function ModeSwitch() {
  const params = useSearchParams()

  useEffect(() => {
    const preset = PRESETS[params.get("preset") ?? ""]
    const data = preset ? preset.data : params.get("data")
    const scenario = preset ? preset.scenario : params.get("scenario")
    try {
      if (data) localStorage.setItem("fusion:data", data)
      else localStorage.removeItem("fusion:data")
      if (scenario) localStorage.setItem("fusion:scenario", scenario)
      else localStorage.removeItem("fusion:scenario")
    } catch {
      // Storage blocked: the page opens in the default mode.
    }
    const to = params.get("to")
    window.location.replace(to && to.startsWith("/") && !to.startsWith("//") ? to : "/markets")
  }, [params])

  return <p style={{ padding: 24, color: "#9C9FAC", fontFamily: "sans-serif" }}>Setting the data mode…</p>
}
