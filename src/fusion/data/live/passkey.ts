/**
 * Live `passkey` adapter. Contract: ../contracts/passkey.ts.
 *
 * `list` reads the authenticators of the user with the user's own session (`httpClient.getAuthenticators`, as `Passkeys.tsx` does
 * after the 2026-10-07 security fix), with `user.authenticators` as the fallback. `add` and `remove` use the core methods
 * `addPasskey` and `removePasskeys` of `@turnkey/react-wallet-kit`: they sign with the session and refresh `user`.
 * No parent org API key. No server action.
 *
 * Passkeys are bound to the host name. Set `passkeyConfig.rpId` to the registrable domain in production, or a passkey made on
 * `app.gwei.exchange` fails on `gwei.exchange` (see docs/frontend/05-turnkey.md).
 */
import { isAuthenticated, isClientReady, mapTurnkeyError, waitFor } from "../chain/turnkey"
import type { AdapterContext, Passkey, PasskeyService } from "../contracts"
import { ServiceError } from "../types"

const NAME_MAX = 40

interface RawAuthenticator {
  authenticatorId: string
  authenticatorName: string
  createdAt?: { seconds?: string } | null
}

function toPasskey(a: RawAuthenticator): Passkey {
  const seconds = Number(a.createdAt?.seconds ?? 0)
  return { id: a.authenticatorId, name: a.authenticatorName || "Passkey", createdAt: seconds > 0 ? seconds * 1000 : Date.now() }
}

export function createLivePasskeyService(ctx: AdapterContext): PasskeyService {
  function requireSession() {
    const tk = ctx.turnkey()
    if (!isClientReady(tk) || !isAuthenticated(tk)) throw new ServiceError("unauthenticated", "Log in to continue.")
    return tk
  }

  const supported = () => typeof window !== "undefined" && typeof window.PublicKeyCredential !== "undefined"

  async function list(): Promise<Passkey[]> {
    if (ctx.identity.get().status !== "loggedIn") return []
    const tk = ctx.turnkey()
    const userId = tk.user?.userId ?? tk.session?.userId
    let authenticators = (tk.user?.authenticators ?? []) as unknown as RawAuthenticator[]
    if (tk.httpClient && userId) {
      try {
        const res = await tk.httpClient.getAuthenticators({ userId })
        authenticators = res.authenticators as unknown as RawAuthenticator[]
      } catch {
        /* the user state is the fallback */
      }
    }
    return authenticators.map(toPasskey)
  }

  return {
    list,

    async add(opts) {
      if (!supported()) throw new ServiceError("passkey_unsupported", "This browser has no passkey support.", { retryable: false })
      const tk = requireSession()
      const name = ((opts?.name ?? "").trim() || "This device").slice(0, NAME_MAX)
      let ids: string[]
      try {
        // A WebAuthn create prompt. A cancelled or timed out prompt rejects.
        ids = await tk.addPasskey({ name, displayName: name })
        await tk.refreshUser()
      } catch (error) {
        throw mapTurnkeyError(error, "passkey-add")
      }
      const id = ids[0]
      await waitFor(ctx, () => !id || ctx.turnkey().user?.authenticators?.some((a) => a.authenticatorId === id), 5_000).catch(() => undefined)
      const found = (await list()).find((p) => p.id === id)
      return found ?? { id: id ?? name, name, createdAt: Date.now() }
    },

    async remove(id) {
      const tk = requireSession()
      const all = await list()
      if (!all.some((p) => p.id === id)) throw new ServiceError("not_found", "This passkey does not exist.", { retryable: false })
      // The last passkey stays. A Google or email sign-in could still work, but the board rule keeps one passkey once a user has one.
      if (all.length <= 1) throw new ServiceError("last_passkey", "The last passkey cannot be removed.", { retryable: false })
      try {
        await tk.removePasskeys({ authenticatorIds: [id] })
        await tk.refreshUser()
      } catch (error) {
        throw mapTurnkeyError(error, "passkey-add")
      }
    },

    async isSupported() {
      return supported()
    },
  }
}
