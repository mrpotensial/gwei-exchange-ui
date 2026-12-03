/**
 * `system` service: explorer links, clipboard, connection status, gas estimate, PWA install and update, health.
 * It has no backend. Every method reads the browser or the WebSocket manager.
 */
import { z } from "zod"

import type { Unsubscribe } from "../types"
import { decimalSchema, moneySchema } from "../types"
import type { ServiceFactory } from "./context"

export const connectionStatusSchema = z.enum(["live", "reconnecting", "offline"])
export type ConnectionStatus = z.infer<typeof connectionStatusSchema>

export const connectionStateSchema = z.object({
  /**
   * "live": the WebSocket is open. "reconnecting": retries remain (shows "Reconnecting"). "offline": the last retry failed or the
   * browser is offline (shows "Offline. Prices paused."). Prices turn grey when the status is not "live" (grey, not red or green).
   */
  status: connectionStatusSchema,
  /** The retry in progress (1 to `maxAttempts`). `null` when live. */
  attempt: z.number().int().nullable(),
  maxAttempts: z.number().int(),
})
export type ConnectionState = z.infer<typeof connectionStateSchema>

export const gasEstimateSchema = z.object({
  /** Gwei. */
  gasPrice: decimalSchema,
  /** For the presets dialog "Recommended fee" and "Max fee" (hidden while `FEE_FIELDS_WIRED` is false). `null` shows the dash. */
  recommendedFee: moneySchema.nullable(),
  maxFee: moneySchema.nullable(),
})
export type GasEstimate = z.infer<typeof gasEstimateSchema>

export const pwaStateSchema = z.object({
  /** "chromium": `beforeinstallprompt` exists. "ios": iPhone Safari. "other". */
  platform: z.enum(["chromium", "ios", "other"]),
  /** Running as an installed app (standalone). */
  installed: z.boolean(),
  /** The install dialog can show: the browser fired `beforeinstallprompt` and the dismiss window passed. */
  canPrompt: z.boolean(),
  /** A new service worker waits. The update card shows. */
  updateAvailable: z.boolean(),
  /**
   * The "Add to Home Screen" steps sheet can show (iPhone Safari, not installed, the dismiss window passed). iOS has no install
   * prompt, so `canPrompt` stays false there. Optional: an older adapter that omits it counts as false.
   */
  canGuide: z.boolean().optional(),
})
export type PwaState = z.infer<typeof pwaStateSchema>

export const healthSchema = z.object({ ok: z.boolean(), version: z.string().nullable() })
export type Health = z.infer<typeof healthSchema>

export interface SystemService {
  /**
   * Explorer link for a transaction on the current network (`networks[net].explorerUrl`, monadscan.com on 143).
   * Pure and synchronous. Never link to Sepolia (V9).
   */
  explorerTxUrl(txHash: string): string
  explorerAddressUrl(address: string): string

  /** Copy text. Live source: `navigator.clipboard`. Falls back to `execCommand("copy")`. */
  copy(text: string): Promise<void>

  /**
   * WebSocket and browser connection state for the status bar and the mobile pill.
   * Live source: `useWebSocketConnection()` (`src/providers/websocket-provider.tsx`) and `navigator.onLine`.
   * Change needed: `wsManager` emits only connected and disconnected. Add a `reconnecting` event with the attempt count
   * (`src/lib/api/websocket.ts`, retries 10 times, 1 s doubling to 30 s).
   */
  getConnection(): Promise<ConnectionState>
  subscribeConnection(listener: (state: ConnectionState) => void): Unsubscribe
  /** "Reconnect". */
  reconnect(): Promise<void>

  /**
   * Gas price and fee estimates. `null` when the RPC does not answer.
   * Live source: `eth_gasPrice` and `eth_feeHistory` through `/api/rpc` (both are on the whitelist). Replaces `system.gasEstimate()`.
   */
  getGasEstimate(): Promise<GasEstimate | null>

  /** Install and update state. Live source: `PWAManager.tsx`, `PWAInstallPopup.tsx`, `beforeinstallprompt`, service worker `updatefound`. */
  getPwaState(): Promise<PwaState>
  subscribePwa(listener: (state: PwaState) => void): Unsubscribe
  /** Show the browser install prompt. */
  promptInstall(): Promise<"accepted" | "dismissed">
  /** "Not now": hide the install dialog for 7 days. A declined browser prompt hides it for 3 days. Close hides it until reload. */
  dismissInstall(kind: "later" | "declined" | "close"): Promise<void>
  /** "Update": `SKIP_WAITING`, then the page reloads. */
  applyUpdate(): Promise<void>
  /** "Later": hide the update card for 24 hours (`pwa-update-dismissed`). */
  dismissUpdate(): Promise<void>

  /** Backend health. Live source: `GET /api/health` (Next). Do not use the backend `/health/status` (503 degraded). */
  getHealth(): Promise<Health>
}

export type SystemServiceFactory = ServiceFactory<SystemService>
