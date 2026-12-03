/**
 * `passkey` service: the passkeys of the account (Settings, Welcome).
 * Live source: Turnkey `user.authenticators` and the core methods `addPasskey`, `removePasskeys` (`ctx.turnkey()`).
 * Set `passkeyConfig.rpId` to the registrable domain in production, or a passkey made on `app.gwei.exchange` fails on `gwei.exchange`.
 */
import { z } from "zod"

import type { ServiceFactory } from "./context"

export const passkeySchema = z.object({
  /** Turnkey authenticator id. */
  id: z.string(),
  /** "This device", "iPhone". */
  name: z.string(),
  /** ms. The row shows "Added 3 days ago". */
  createdAt: z.number(),
})
export type Passkey = z.infer<typeof passkeySchema>

export interface PasskeyService {
  /** The passkeys of the user. Live source: `user.authenticators` (`authenticatorName`, `createdAt.seconds`). Empty array when logged out. */
  list(): Promise<Passkey[]>

  /**
   * Add a passkey (a WebAuthn create prompt). Live source: `addPasskey({ name, displayName })`, then `refreshUser()`.
   * Welcome uses the same call with the name "This device".
   * Errors: `passkey_cancelled` ("Passkey not added. Try again."), `passkey_unsupported`, `unauthenticated`, `unavailable`.
   */
  add(opts?: { name?: string }): Promise<Passkey>

  /**
   * Remove a passkey. No amber button. The last passkey cannot be removed while it is the last sign-in method.
   * Live source: `removePasskeys({ authenticatorIds: [id] })`, then `refreshUser()`.
   * Errors: `last_passkey`, `last_method`, `not_found`, `unauthenticated`.
   */
  remove(id: string): Promise<void>

  /** `true` when the browser has WebAuthn (`PublicKeyCredential`). Live source: browser. */
  isSupported(): Promise<boolean>
}

export type PasskeyServiceFactory = ServiceFactory<PasskeyService>
