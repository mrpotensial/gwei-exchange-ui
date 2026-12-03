/**
 * Fusion environment. Reads the NEXT_PUBLIC_* variables once, at module load.
 *
 * Every variable is read with a static `process.env.NEXT_PUBLIC_X` reference. Next inlines static references
 * at build time. A dynamic lookup such as `process.env[name]` stays empty in browser code.
 * Do not import `@/env.mjs` here: it validates server variables and has no Fusion keys.
 */

export type FusionNetwork = "mainnet" | "testnet"

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback
  const v = value.trim().toLowerCase()
  if (v === "false" || v === "0" || v === "off" || v === "no") return false
  if (v === "true" || v === "1" || v === "on" || v === "yes") return true
  return fallback
}

/**
 * Accepts "mainnet", "testnet", "monad-mainnet" and "monad-testnet".
 * Ignores the v1 values "monad" (which meant testnet) and "sepolia". They would flip the Fusion default by mistake.
 */
function parseNetwork(value: string | undefined): FusionNetwork {
  const v = (value ?? "").trim().toLowerCase()
  if (v === "testnet" || v === "monad-testnet") return "testnet"
  return "mainnet"
}

const IS_PRODUCTION = process.env.NODE_ENV === "production"

export const fusionEnv = Object.freeze({
  /** `NEXT_PUBLIC_FAUCET_ENABLED`. Default true. "false" hides the Faucet tab, `/faucet` and every "Get test tokens" button. */
  FAUCET_ENABLED: parseBool(process.env.NEXT_PUBLIC_FAUCET_ENABLED, true),
  /** `NEXT_PUBLIC_FUSION_DATA`. Build-time mode overrides, for example "limit=live,alerts=mock" or "*=mock". */
  FUSION_DATA: process.env.NEXT_PUBLIC_FUSION_DATA ?? "",
  /** `NEXT_PUBLIC_NETWORK`. Default network when the device has no stored choice. Default "mainnet". */
  NETWORK: parseNetwork(process.env.NEXT_PUBLIC_NETWORK),
  /** `NEXT_PUBLIC_WS_URL`. Market WebSocket. The default is the Gwei backend, also in development. */
  WS_URL: process.env.NEXT_PUBLIC_WS_URL || "wss://api.gwei.exchange/ws",
  /** True in a production build. The dev-only overrides (localStorage modes and scenarios) are off when true. */
  IS_PRODUCTION,
})

export type FusionEnv = typeof fusionEnv
