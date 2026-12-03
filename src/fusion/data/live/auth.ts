/**
 * Live `auth` adapter. Contract: ../contracts/auth.ts.
 *
 * Built on the headless core methods of `@turnkey/react-wallet-kit` 1.9.0, read through `ctx.turnkey()`:
 * `initOtp`, `verifyOtp`, `loginWithOtp`, `signUpWithOtp`, `loginWithPasskey`, `handleGoogleOauth` and `handleAppleOauth`
 * (headless popup or redirect, no kit modal), `completeOauth`, `logout`, `updateUserName`, `addOauthProvider`,
 * `removeOauthProviders`, `updateUserEmail`, `removeUserEmail`. No `handleLogin`. No `@turnkey/sdk-react`. No server action.
 * No call that needs the parent org API key: every call goes through the Turnkey auth proxy or the user's own session.
 *
 * Session and "Welcome back": `ServicesProvider` derives the identity (`ctx.identity`) from Turnkey and the session marker
 * (`STORAGE_KEYS.sessionMarker`). A stored marker with `authState` "unauthenticated" is "expired". `getSession()` reads that identity.
 * Needs a real Turnkey org: with the dummy local values the client never gets ready and every login method throws `unavailable`.
 */
import { OtpType } from "@turnkey/react-wallet-kit"

import { OTP_RESEND_SECONDS, SAVED_ACCOUNTS_MAX } from "../../lib/constants"
import {
  displayNameOf,
  isAuthenticated,
  isClientReady,
  isPrivateRelayEmail,
  mapTurnkeyError,
  readActiveAddress,
  readAuthMethod,
  readSavedAccounts,
  removeSavedAccountById,
  saveReturnTo,
  savePendingProvider,
  shouldUseRedirectFlow,
  subOrgParams,
  takeAuthenticationResult,
  takePendingProvider,
  takeReturnTo,
  upsertSavedAccount,
  waitFor,
  waitForLogin,
  waitForReady,
  writeActiveAddress,
  writeAuthMethod,
  writeSavedAccounts,
  clearAuthMethod,
  decodeJwtClaims,
  type LoginMethodName,
  type TurnkeyUser,
} from "../chain/turnkey"
import type {
  AdapterContext,
  AuthService,
  EmailCodeRequest,
  LinkedMethods,
  LoginResult,
  OAuthProvider,
  Profile,
  Session,
  SignUpProgress,
  TurnkeyHandle,
} from "../contracts"
import { ServiceError } from "../types"

/** An email code is valid for 5 minutes (Turnkey). */
const OTP_LIFETIME_MS = 5 * 60 * 1000
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const NAME_MAX = 40
const GOOGLE_ISSUER = /accounts\.google\.com/i
const APPLE_ISSUER = /appleid\.apple\.com/i
/** The name that every sign-up got before Fusion. Replaced at the first login. */
const LEGACY_USER_NAME = "Gwei Exchange User"

function localPart(email: string): string {
  const at = email.indexOf("@")
  return at > 0 ? email.slice(0, at) : email
}

function assertOnline(): void {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new ServiceError("offline", "You are offline.")
}

interface VerifiedOtp {
  publicKey: string
  verificationToken: string
  isNew: boolean
}

export function createLiveAuthService(ctx: AdapterContext): AuthService {
  /** Verified codes by `otpId`. A failed sign-up retries with the same token, so the user needs no new code (the token lives 1 hour). */
  const verified = new Map<string, VerifiedOtp>()

  // -------------------------------------------------------------------------------------------------------------
  // Session
  // -------------------------------------------------------------------------------------------------------------
  function currentSession(): Session {
    const identity = ctx.identity.get()
    if (identity.status !== "loggedIn") {
      return { status: identity.status, userId: null, accountKey: null, displayName: null, email: null, method: null, expiresAt: null }
    }
    const tk = ctx.turnkey()
    const user = tk.user
    const orgId = tk.session?.organizationId ?? null
    const expiry = tk.session?.expiry
    return {
      status: "loggedIn",
      userId: tk.session?.userId ?? user?.userId ?? null,
      accountKey: identity.accountKey,
      displayName: displayNameOf(user),
      email: user?.userEmail ?? null,
      method: readAuthMethod(orgId),
      expiresAt: typeof expiry === "number" ? expiry * 1000 : null,
    }
  }

  function requireSession(): TurnkeyHandle {
    const tk = ctx.turnkey()
    if (!isClientReady(tk) || !isAuthenticated(tk)) throw new ServiceError("unauthenticated", "Log in to continue.")
    return tk
  }

  async function requireUser(): Promise<{ tk: TurnkeyHandle; user: TurnkeyUser }> {
    let tk = requireSession()
    if (!tk.user) {
      try {
        await tk.refreshUser()
      } catch (error) {
        throw mapTurnkeyError(error, "profile")
      }
      tk = ctx.turnkey()
    }
    if (!tk.user) throw new ServiceError("unavailable", "Could not read the profile.", { retryable: true })
    return { tk, user: tk.user }
  }

  /** Save the account to this device and remember how it signed in. */
  function rememberLogin(method: LoginMethodName): void {
    const tk = ctx.turnkey()
    const orgId = tk.session?.organizationId
    if (!orgId) return
    upsertSavedAccount({ id: orgId, name: displayNameOf(tk.user) ?? "Account", email: tk.user?.userEmail ?? null, method, lastUsed: Date.now() })
    writeAuthMethod(orgId, method)
  }

  /** A sign-up through the redirect flow gets the old constant as its name. Replace it with the start of the email. Best effort. */
  async function fixLegacyName(): Promise<void> {
    try {
      const tk = ctx.turnkey()
      const user = tk.user
      if (!user || (user.userName ?? "").trim() !== LEGACY_USER_NAME) return
      const email = user.userEmail && !isPrivateRelayEmail(user.userEmail) ? localPart(user.userEmail) : null
      if (!email) return
      await tk.updateUserName({ userName: email.slice(0, NAME_MAX) })
    } catch {
      /* the name stays. Settings can change it. */
    }
  }

  async function finishLogin(method: LoginMethodName, isNewUser: boolean): Promise<LoginResult> {
    try {
      await waitForLogin(ctx)
    } catch {
      throw new ServiceError("unavailable", "Sign-in did not finish.", { retryable: true })
    }
    // A returning user keeps the wallet that was active on this device.
    const stored = readActiveAddress(ctx.getAccountKey())
    if (stored) {
      const known = ctx.turnkey().wallets.some((w) => "accounts" in w && w.accounts.some((a) => a.address.toLowerCase() === stored.toLowerCase()))
      if (known) {
        // Also write the plain key, which `ServicesProvider` reads each time Turnkey state changes.
        writeActiveAddress(ctx.getAccountKey(), stored)
        ctx.identity.set({ activeAddress: stored })
      }
    }
    rememberLogin(method)
    return { isNewUser, session: currentSession() }
  }

  // -------------------------------------------------------------------------------------------------------------
  // OAuth
  // -------------------------------------------------------------------------------------------------------------
  /** The kit calls `onOauthSuccess` without waiting for it, so a promise carries the result of the callback. */
  function oauthCallback<T>(work: (input: { oidcToken: string; publicKey: string; providerName: string }) => Promise<T>) {
    let resolve!: (value: T) => void
    let reject!: (reason: unknown) => void
    const result = new Promise<T>((res, rej) => {
      resolve = res
      reject = rej
    })
    // The popup closed or was blocked: `handleXOauth` rejects and the callback never runs. Nobody awaits `result` then.
    result.catch(() => undefined)
    return {
      result,
      onOauthSuccess: (input: { oidcToken: string; publicKey: string; providerName: string }) => {
        work(input).then(resolve, reject)
      },
    }
  }

  async function runOAuth<T>(tk: TurnkeyHandle, provider: OAuthProvider, work: (input: { oidcToken: string; publicKey: string; providerName: string }) => Promise<T>): Promise<T> {
    const { result, onOauthSuccess } = oauthCallback(work)
    const open = provider === "google" ? tk.handleGoogleOauth : tk.handleAppleOauth
    try {
      await open({ openInPage: false, onOauthSuccess })
      return await Promise.race([
        result,
        new Promise<never>((_, reject) => setTimeout(() => reject(new ServiceError("timeout", "Sign-in took too long.", { retryable: true })), 60_000)),
      ])
    } catch (error) {
      throw mapTurnkeyError(error, "oauth")
    }
  }

  async function oauthLogin(provider: OAuthProvider, opts?: { returnTo?: string }): Promise<LoginResult> {
    assertOnline()
    const tk = await waitForReady(ctx)

    if (shouldUseRedirectFlow()) {
      // Safari and touch devices: the page leaves and comes back to /auth/return, where `completeRedirect()` runs.
      saveReturnTo(opts?.returnTo)
      savePendingProvider(provider)
      try {
        const open = provider === "google" ? tk.handleGoogleOauth : tk.handleAppleOauth
        await open({ openInPage: true })
      } catch (error) {
        throw mapTurnkeyError(error, "oauth")
      }
      return new Promise<LoginResult>(() => undefined)
    }

    const outcome = await runOAuth(tk, provider, async ({ oidcToken, publicKey, providerName }) => {
      const claims = decodeJwtClaims(oidcToken)
      const email = claims.email && !isPrivateRelayEmail(claims.email) ? localPart(claims.email) : null
      const userName = (claims.name || claims.given_name || email || "Account").slice(0, NAME_MAX)
      const res = await tk.completeOauth({ oidcToken, publicKey, providerName, createSubOrgParams: subOrgParams({ userName }) })
      return { isNew: String(res.action) === "SIGNUP" }
    })
    return finishLogin(provider, outcome.isNew)
  }

  // -------------------------------------------------------------------------------------------------------------
  // Service
  // -------------------------------------------------------------------------------------------------------------
  const service: AuthService = {
    async getSession() {
      return currentSession()
    },

    subscribeSession(listener) {
      let last = JSON.stringify(currentSession())
      const check = () => {
        const next = currentSession()
        const json = JSON.stringify(next)
        if (json === last) return
        last = json
        listener(next)
      }
      const offTurnkey = ctx.onTurnkeyChange(check)
      const offIdentity = ctx.identity.subscribe(check)
      return () => {
        offTurnkey()
        offIdentity()
      }
    },

    async listSavedAccounts() {
      return readSavedAccounts()
    },

    async removeSavedAccount(id) {
      return removeSavedAccountById(id)
    },

    async restoreSavedAccount(account) {
      const rest = readSavedAccounts().filter((a) => a.id !== account.id)
      writeSavedAccounts([account, ...rest].slice(0, SAVED_ACCOUNTS_MAX))
    },

    loginWithOAuth: oauthLogin,

    async requestEmailCode(email) {
      const contact = String(email ?? "").trim()
      if (!EMAIL_RE.test(contact)) throw new ServiceError("invalid_input", "Enter a valid email.", { retryable: false })
      assertOnline()
      const tk = await waitForReady(ctx)
      try {
        const otpId = await tk.initOtp({ otpType: OtpType.Email, contact })
        const now = Date.now()
        const request: EmailCodeRequest = { otpId, email: contact, expiresAt: now + OTP_LIFETIME_MS, resendAt: now + OTP_RESEND_SECONDS * 1000 }
        return request
      } catch (error) {
        throw mapTurnkeyError(error, "otp")
      }
    },

    async verifyEmailCode(request, onProgress?: (step: SignUpProgress) => void) {
      assertOnline()
      const tk = await waitForReady(ctx)
      const contact = request.email.trim()
      onProgress?.("verifying")

      let entry = verified.get(request.otpId)
      if (!entry) {
        try {
          // The verification token is bound to this key pair. Login and sign-up must use the same one.
          const publicKey = await tk.createApiKeyPair()
          const res = await tk.verifyOtp({ otpId: request.otpId, otpCode: request.code, contact, otpType: OtpType.Email, publicKey })
          entry = { publicKey, verificationToken: res.verificationToken, isNew: !res.subOrganizationId }
          verified.set(request.otpId, entry)
        } catch (error) {
          throw mapTurnkeyError(error, "otp")
        }
      }

      try {
        if (entry.isNew) {
          onProgress?.("creating")
          await tk.signUpWithOtp({
            verificationToken: entry.verificationToken,
            contact,
            otpType: OtpType.Email,
            createSubOrgParams: subOrgParams({ userName: localPart(contact).slice(0, NAME_MAX) }),
            publicKey: entry.publicKey,
          })
        } else {
          await tk.loginWithOtp({ verificationToken: entry.verificationToken, publicKey: entry.publicKey })
        }
      } catch (error) {
        const mapped = mapTurnkeyError(error, "otp")
        if (entry.isNew) {
          // Keep the token: "Try again" needs no new code.
          if (mapped.code === "offline") throw mapped
          throw new ServiceError("setup_failed", "Could not finish setting up.", { cause: error, retryable: true })
        }
        verified.delete(request.otpId)
        throw mapped
      }
      verified.delete(request.otpId)
      if (entry.isNew) onProgress?.("ready")
      return finishLogin("email", entry.isNew)
    },

    async loginWithPasskey() {
      assertOnline()
      const tk = await waitForReady(ctx)
      try {
        // Discoverable credential: the browser shows its own picker, no email needed. Never `signUpWithPasskey`.
        await tk.loginWithPasskey()
      } catch (error) {
        throw mapTurnkeyError(error, "passkey-login")
      }
      return finishLogin("passkey", false)
    },

    async loginAsSaved(id) {
      const hit = readSavedAccounts().find((a) => a.id === id)
      if (!hit) throw new ServiceError("not_found", "This account is not saved on this device.", { retryable: false })
      if (hit.method === "email") {
        if (!hit.email) throw new ServiceError("invalid_input", "This saved account has no email.", { retryable: false })
        return { kind: "needsCode", request: await service.requestEmailCode(hit.email) }
      }
      if (hit.method === "passkey") return { kind: "loggedIn", result: await service.loginWithPasskey() }
      // Google and Apple: the call takes no login hint, so the user can pick another account in the window.
      return { kind: "loggedIn", result: await oauthLogin(hit.method) }
    },

    async completeRedirect(onProgress) {
      // Read the provider first: an error must name it ("Google sign-in did not finish"). With no pending sign-in
      // (the page was opened directly) the error names no provider and the screen shows the neutral wording.
      const pending = takePendingProvider()
      const provider = pending ?? "google"
      const fail = (code: "popup_closed" | "unavailable") =>
        new ServiceError(code, "Sign-in did not finish.", { retryable: true, ...(pending ? { detail: { provider: pending } } : {}) })
      try {
        await waitForReady(ctx, 20_000)
      } catch {
        throw fail("unavailable")
      }
      // The provider runs `completeRedirectOauth()` on mount. Google puts an error in the URL when the user said no.
      if (typeof window !== "undefined" && window.location) {
        const params = new URLSearchParams(`${window.location.search.replace(/^\?/, "")}&${window.location.hash.replace(/^#/, "")}`)
        const error = params.get("error")
        if (error) throw fail(error === "access_denied" ? "popup_closed" : "unavailable")
      }
      try {
        await waitForLogin(ctx, 30_000)
      } catch {
        throw fail("unavailable")
      }
      const recorded = takeAuthenticationResult()
      const created = Number((ctx.turnkey().user as { createdAt?: { seconds?: string } } | undefined)?.createdAt?.seconds ?? 0)
      // Without `recordAuthenticationResult` in the provider callbacks, an account made in the last 2 minutes counts as new.
      const isNew = recorded ? recorded.action === "SIGNUP" : created > 0 && Date.now() / 1000 - created < 120
      if (isNew) {
        onProgress?.("creating")
        await fixLegacyName()
      }
      return finishLogin(provider, isNew)
    },

    async consumeReturnTo() {
      return takeReturnTo()
    },

    async logout() {
      // Clear the marker first: the provider then sees an explicit log out, not an expired session.
      ctx.identity.markExplicitLogout()
      const tk = ctx.turnkey()
      try {
        if (isClientReady(tk) && isAuthenticated(tk)) await tk.logout()
      } catch (error) {
        const mapped = mapTurnkeyError(error, "login")
        // No session to end is fine: the goal is a logged out device.
        if (mapped.code !== "unauthenticated") throw mapped
      } finally {
        ctx.identity.markExplicitLogout()
        clearAuthMethod()
      }
    },

    isOnline() {
      return typeof navigator === "undefined" || navigator.onLine !== false
    },

    onSessionExpired(listener) {
      let last = ctx.identity.get().status
      return ctx.identity.subscribe(() => {
        const next = ctx.identity.get().status
        if (last === "loggedIn" && next === "expired") listener()
        last = next
      })
    },

    async getProfile(): Promise<Profile> {
      const { user } = await requireUser()
      const email = user.userEmail ?? null
      const relay = isPrivateRelayEmail(email)
      // A private relay address is the address of the account: the profile card shows it (G-Settings `noEmail`), flagged as a relay.
      return { displayName: displayNameOf(user) ?? "Account", email, emailIsPrivateRelay: relay }
    },

    async updateDisplayName(name) {
      const userName = String(name ?? "").trim()
      if (userName.length < 1 || userName.length > NAME_MAX) throw new ServiceError("invalid_input", `Use 1 to ${NAME_MAX} characters.`, { retryable: false })
      const { tk } = await requireUser()
      try {
        await tk.updateUserName({ userName })
        await tk.refreshUser()
      } catch (error) {
        throw mapTurnkeyError(error, "profile")
      }
      await waitFor(ctx, () => ctx.turnkey().user?.userName === userName, 5_000).catch(() => undefined)
      return service.getProfile()
    },

    async getLinkedMethods(): Promise<LinkedMethods> {
      const { user } = await requireUser()
      return linkedOf(user)
    },

    async linkProvider(provider) {
      assertOnline()
      const tk = requireSession()
      if (shouldUseRedirectFlow()) {
        // The kit stores the add-provider intent and finishes it when the page comes back. It shows no modal with `successPageDuration: 0`.
        saveReturnTo("/settings")
        try {
          await tk.handleAddOauthProvider({ providerName: provider as never, openInPage: true, successPageDuration: 0 })
        } catch (error) {
          throw mapTurnkeyError(error, "link")
        }
        return new Promise<LinkedMethods>(() => undefined)
      }
      try {
        await runOAuth(tk, provider, async ({ oidcToken, providerName }) => {
          // The provider name must be unique in the account. A timestamp keeps it unique, as the kit does for a login.
          return tk.addOauthProvider({ providerName: `${providerName}-${Date.now()}`, oidcToken })
        })
        await tk.refreshUser()
      } catch (error) {
        throw mapTurnkeyError(error, "link")
      }
      const issuer = provider === "google" ? GOOGLE_ISSUER : APPLE_ISSUER
      await waitFor(ctx, () => ctx.turnkey().user?.oauthProviders?.some((p) => issuer.test(p.issuer)), 5_000).catch(() => undefined)
      return linkedOf((await requireUser()).user)
    },

    async linkEmail(request) {
      assertOnline()
      const tk = requireSession()
      const email = request.email.trim()
      try {
        const res = await tk.verifyOtp({ otpId: request.otpId, otpCode: request.code, contact: email, otpType: OtpType.Email })
        await tk.updateUserEmail({ email, verificationToken: res.verificationToken })
        await tk.refreshUser()
      } catch (error) {
        throw mapTurnkeyError(error, "link")
      } finally {
        // `verifyOtp` made a key pair that nothing uses.
        void tk.clearUnusedKeyPairs().catch(() => undefined)
      }
      await waitFor(ctx, () => ctx.turnkey().user?.userEmail === email, 5_000).catch(() => undefined)
      return linkedOf((await requireUser()).user)
    },

    async unlinkMethod(method) {
      const { tk, user } = await requireUser()
      const linked = linkedOf(user)
      const count = (linked.google ? 1 : 0) + (linked.apple ? 1 : 0) + (linked.email ? 1 : 0) + linked.passkeyCount
      // Turnkey lets a user remove the last method and lock themselves out. The app does not.
      if (count <= 1) throw new ServiceError("last_method", "At least one sign-in method must stay linked.", { retryable: false })
      try {
        if (method === "email") {
          await tk.removeUserEmail()
        } else {
          const issuer = method === "google" ? GOOGLE_ISSUER : APPLE_ISSUER
          const ids = (user.oauthProviders ?? []).filter((p) => issuer.test(p.issuer)).map((p) => p.providerId)
          if (ids.length === 0) throw new ServiceError("not_found", "This account is not linked.", { retryable: false })
          await tk.removeOauthProviders({ providerIds: ids })
        }
        await tk.refreshUser()
      } catch (error) {
        throw mapTurnkeyError(error, "link")
      }
      await waitFor(ctx, () => {
        const u = ctx.turnkey().user
        if (!u) return null
        if (method === "email") return !u.userEmail
        const issuer = method === "google" ? GOOGLE_ISSUER : APPLE_ISSUER
        return !(u.oauthProviders ?? []).some((p) => issuer.test(p.issuer))
      }, 5_000).catch(() => undefined)
      return linkedOf((await requireUser()).user)
    },
  }

  return service
}

/** Linked sign-in methods of a user. Match the providers by `issuer`, never by `providerName` (a free label). */
function linkedOf(user: TurnkeyUser): LinkedMethods {
  const providers = user.oauthProviders ?? []
  const google = providers.find((p) => GOOGLE_ISSUER.test(p.issuer))
  const apple = providers.find((p) => APPLE_ISSUER.test(p.issuer))
  return {
    google: google ? { id: google.providerId, label: null } : null,
    apple: apple ? { id: apple.providerId, label: null } : null,
    email: user.userEmail ? { id: null, label: user.userEmail } : null,
    passkeyCount: (user.authenticators ?? []).length,
  }
}
