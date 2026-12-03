/**
 * Mock `auth` adapter. Contract: ../contracts/auth.ts. Scenarios: see `mockAuthStore` in ../fixtures/auth.ts and
 * design-v2/build/ctx/SERVICE-CATALOGUE.md (auth). Every login board state can be reached with a scenario.
 *
 * In mock mode `ServicesProvider` derives the identity from `getSession()` and `wallet.getActive()`, and listens to
 * `subscribeSession`. So a login here changes the whole app.
 * Use `byScenario`-style flags from `scenarioFlags("auth")`. The default scenario is `loggedIn` (the board user "zee").
 */
import { OTP_RESEND_SECONDS, SAVED_ACCOUNTS_MAX } from "../../lib/constants"
import type { AdapterContext, AuthService, EmailCodeRequest, LinkedMethods, LoginResult, OAuthProvider, Profile, Session, SignUpProgress } from "../contracts"
import { MOCK_ACCOUNT_KEY, MOCK_EMAIL, MOCK_NEW_USER_EMAIL, MOCK_USER_ID, mockAuthStore, type MockAuthState } from "../fixtures/auth"
import { mockPasskeyStore } from "../fixtures/passkey"
import { scenarioFlags } from "../fixtures/wallet"
import { ServiceError } from "../types"
import { MOCK_TIMING, mockLatency, mockWrite, sleep } from "./_infra"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PENDING = <T>(): Promise<T> => new Promise<T>(() => undefined)

function localPart(email: string): string {
  return email.slice(0, Math.max(1, email.indexOf("@")))
}

function sessionOf(state: MockAuthState): Session {
  if (state.status === "loggedIn") {
    return {
      status: "loggedIn",
      userId: MOCK_USER_ID,
      accountKey: MOCK_ACCOUNT_KEY,
      displayName: state.displayName,
      email: state.email,
      method: state.method,
      expiresAt: state.expiresAt,
    }
  }
  return { status: state.status, userId: null, accountKey: null, displayName: null, email: null, method: null, expiresAt: null }
}

export function createMockAuthService(ctx: AdapterContext): AuthService {
  const store = () => mockAuthStore()
  let returnTo: string | null = null
  let otpCounter = 0

  const offlineGuard = async () => {
    if (scenarioFlags("auth").has("offline")) {
      await sleep(MOCK_TIMING.latencyMs)
      throw new ServiceError("offline", "You are offline.")
    }
  }

  /** Log in (or sign up) and save the account to the mock device. */
  function finishLogin(method: MockAuthState["method"], who: { email?: string | null; name?: string | null } = {}): LoginResult {
    const flags = scenarioFlags("auth")
    const isNewUser = flags.has("newuser")
    const state = store().get()
    const email = who.email ?? (isNewUser ? MOCK_NEW_USER_EMAIL : MOCK_EMAIL)
    const displayName = who.name ?? (isNewUser ? localPart(email) : "zee")
    const now = Date.now()
    const record = { id: isNewUser ? "mock-org-new" : "mock-org-zee", name: displayName, email, method: method ?? "email", lastUsed: now }
    const saved = [record, ...state.saved.filter((a) => a.id !== record.id)].slice(0, SAVED_ACCOUNTS_MAX)
    store().set({ ...state, status: "loggedIn", method, email, displayName, saved, isNewUser, expiresAt: now + 15 * 60 * 1000 })
    return { isNewUser, session: sessionOf(store().get()) }
  }

  const service: AuthService = {
    getSession: () => mockLatency("auth", () => sessionOf(store().get())),

    subscribeSession(listener) {
      return store().subscribe(() => listener(sessionOf(store().get())))
    },

    listSavedAccounts: () => mockLatency("auth", () => [...store().get().saved].sort((a, b) => b.lastUsed - a.lastUsed)),

    async removeSavedAccount(id) {
      return mockWrite("auth", () => {
        const state = store().get()
        const hit = state.saved.find((a) => a.id === id) ?? null
        if (hit) store().set({ ...state, saved: state.saved.filter((a) => a.id !== id) })
        return hit
      }, { ms: 60 })
    },

    async restoreSavedAccount(account) {
      return mockWrite("auth", () => {
        const state = store().get()
        store().set({ ...state, saved: [account, ...state.saved.filter((a) => a.id !== account.id)].slice(0, SAVED_ACCOUNTS_MAX) })
      }, { ms: 60 })
    },

    async loginWithOAuth(provider: OAuthProvider, opts) {
      await offlineGuard()
      returnTo = opts?.returnTo ?? null
      const flags = scenarioFlags("auth")
      if (flags.has("oauthpending")) return PENDING<LoginResult>()
      if (flags.has("popupblocked") || flags.has("blocked")) {
        await sleep(500)
        throw new ServiceError("popup_blocked", "The browser blocked the sign-in window.")
      }
      if (flags.has("popupclosed") || flags.has("closed")) {
        await sleep(900)
        throw new ServiceError("popup_closed", "The sign-in window was closed.")
      }
      await sleep(1400)
      return finishLogin(provider)
    },

    async requestEmailCode(email) {
      await offlineGuard()
      // `resendLimited`: the first code goes out, every later request ("Resend code") is rate limited.
      if (scenarioFlags("auth").has("ratelimited") || (scenarioFlags("auth").has("resendlimited") && otpCounter > 0)) {
        await sleep(MOCK_TIMING.latencyMs)
        throw new ServiceError("rate_limited", "Too many codes were requested. Wait and try again.")
      }
      if (!EMAIL_RE.test(String(email).trim())) throw new ServiceError("invalid_input", "Enter a valid email.", { retryable: false })
      await sleep(700)
      otpCounter += 1
      const now = Date.now()
      const request: EmailCodeRequest = { otpId: `mock-otp-${otpCounter}`, email: String(email).trim(), expiresAt: now + 5 * 60 * 1000, resendAt: now + OTP_RESEND_SECONDS * 1000 }
      return request
    },

    async verifyEmailCode(request, onProgress?: (step: SignUpProgress) => void) {
      await offlineGuard()
      const flags = scenarioFlags("auth")
      onProgress?.("verifying")
      if (flags.has("verifyhold")) return PENDING<LoginResult>()
      await sleep(700)
      if (flags.has("wrongcode")) throw new ServiceError("invalid_code", "That code is wrong.")
      if (flags.has("expiredcode")) throw new ServiceError("expired_code", "That code has expired.")
      if (!/^\d{6}$/.test(String(request.code))) throw new ServiceError("invalid_code", "That code is wrong.")
      if (flags.has("newuser")) {
        // `setupFail` breaks the first step (board N-Account-Login-Setup, cstage 1): before the progress "creating".
        if (flags.has("setupfail")) {
          await sleep(900)
          throw new ServiceError("setup_failed", "Could not finish setting up.", { retryable: true })
        }
        onProgress?.("creating")
        if (flags.has("setuphold")) return PENDING<LoginResult>()
        await sleep(1100)
        onProgress?.("ready")
        await sleep(300)
      }
      return finishLogin("email", { email: request.email, name: flags.has("newuser") ? localPart(request.email) : "zee" })
    },

    async loginWithPasskey() {
      await offlineGuard()
      await sleep(900)
      if (scenarioFlags("auth").has("passkeycancelled")) throw new ServiceError("passkey_cancelled", "The passkey request was cancelled.")
      return finishLogin("passkey", { email: MOCK_EMAIL, name: "zee" })
    },

    async loginAsSaved(id) {
      const hit = store().get().saved.find((a) => a.id === id)
      if (!hit) throw new ServiceError("not_found", "This account is not saved on this device.")
      if (hit.method === "email") {
        if (!hit.email) throw new ServiceError("invalid_input", "This saved account has no email.", { retryable: false })
        return { kind: "needsCode", request: await service.requestEmailCode(hit.email) }
      }
      if (hit.method === "passkey") {
        await offlineGuard()
        await sleep(900)
        if (scenarioFlags("auth").has("passkeycancelled")) throw new ServiceError("passkey_cancelled", "The passkey request was cancelled.")
        return { kind: "loggedIn", result: finishLogin("passkey", { email: hit.email, name: hit.name }) }
      }
      const result = await service.loginWithOAuth(hit.method)
      return { kind: "loggedIn", result }
    },

    async completeRedirect(onProgress?: (step: SignUpProgress) => void) {
      const flags = scenarioFlags("auth")
      if (flags.has("returnsigning")) return PENDING<LoginResult>()
      if (flags.has("returnerror")) {
        await sleep(800)
        // `returnError+returnNone`: the page was opened with no sign-in pending, so the error names no provider.
        if (flags.has("returnnone")) throw new ServiceError("unavailable", "Sign-in did not finish.")
        throw new ServiceError("unavailable", "Sign-in did not finish.", { detail: { provider: flags.has("returnapple") ? "apple" : "google" } })
      }
      // `returnNewHold` alone shows "Setting up your account": it implies `returnNew`.
      const isNew = flags.has("returnnew") || flags.has("returnnewhold")
      if (isNew) {
        await sleep(900)
        onProgress?.("creating")
        if (flags.has("returnnewhold")) return PENDING<LoginResult>()
        await sleep(1200)
      } else {
        await sleep(1000)
      }
      const result = finishLogin("google", { name: isNew ? "new" : "zee", email: isNew ? MOCK_NEW_USER_EMAIL : MOCK_EMAIL })
      return isNew ? { ...result, isNewUser: true } : result
    },

    async consumeReturnTo() {
      const value = returnTo
      returnTo = null
      return value
    },

    async logout() {
      await mockWrite("auth", () => {
        ctx.identity.markExplicitLogout()
        store().set({ ...store().get(), status: "loggedOut", method: null, email: null, displayName: null, expiresAt: null, isNewUser: false })
      }, { ms: 120 })
    },

    isOnline: () => !scenarioFlags("auth").has("offline"),

    onSessionExpired(listener) {
      let last = store().get().status
      return store().subscribe(() => {
        const next = store().get().status
        if (last === "loggedIn" && next === "expired") listener()
        last = next
      })
    },

    getProfile: () =>
      mockLatency("auth", (): Profile => {
        const state = store().get()
        if (scenarioFlags("auth").has("noemail")) return { displayName: state.displayName ?? "zee", email: "k7x2p9qd4m@privaterelay.appleid.com", emailIsPrivateRelay: true }
        return { displayName: state.displayName ?? "zee", email: state.email, emailIsPrivateRelay: false }
      }),

    async updateDisplayName(name) {
      const trimmed = String(name).trim()
      if (trimmed.length < 1 || trimmed.length > 40) throw new ServiceError("invalid_input", "Use 1 to 40 characters.", { retryable: false })
      return mockWrite("auth", (): Profile => {
        store().set({ ...store().get(), displayName: trimmed })
        return { displayName: trimmed, email: store().get().email, emailIsPrivateRelay: false }
      }, { ms: 200 })
    },

    // Scenario `linkedLoading`: the linked methods never resolve (G-Settings `loading: true`: Passkeys and Linked accounts show skeleton rows).
    getLinkedMethods: () => (scenarioFlags("auth").has("linkedloading") ? new Promise<LinkedMethods>(() => undefined) : mockLatency("auth", (): LinkedMethods => linkedOf())),

    async linkProvider(provider) {
      const flags = scenarioFlags("auth")
      await sleep(1400)
      if (flags.has("linkerror") && provider === "apple") throw new ServiceError("already_linked", "This Apple account is already linked to another Gwei account.", { retryable: false })
      if (flags.has("popupblocked") || flags.has("blocked")) throw new ServiceError("popup_blocked", "The browser blocked the sign-in window.")
      if (flags.has("popupclosed") || flags.has("closed")) throw new ServiceError("popup_closed", "The sign-in window was closed.")
      const state = store().get()
      store().set({ ...state, linked: { ...state.linked, [provider]: { id: `mock-provider-${provider}`, label: null } } })
      return linkedOf()
    },

    async linkEmail(request) {
      const flags = scenarioFlags("auth")
      await sleep(700)
      if (flags.has("wrongcode") || !/^\d{6}$/.test(String(request.code))) throw new ServiceError("invalid_code", "That code is wrong.")
      if (flags.has("expiredcode")) throw new ServiceError("expired_code", "That code has expired.")
      if (flags.has("linkerror")) throw new ServiceError("already_linked", "This email is already linked to another Gwei account.", { retryable: false })
      const state = store().get()
      store().set({ ...state, linked: { ...state.linked, email: { id: null, label: request.email } }, email: state.email ?? request.email })
      return linkedOf()
    },

    async unlinkMethod(method) {
      await sleep(600)
      const linked = linkedOf()
      const count = (linked.google ? 1 : 0) + (linked.apple ? 1 : 0) + (linked.email ? 1 : 0) + linked.passkeyCount
      if (count <= 1) throw new ServiceError("last_method", "At least one sign-in method must stay linked.", { retryable: false })
      const state = store().get()
      store().set({ ...state, linked: { ...state.linked, [method]: null } })
      return linkedOf()
    },
  }

  function linkedOf(): LinkedMethods {
    const flags = scenarioFlags("auth")
    const state = store().get()
    const passkeyCount = flags.has("onlymethod") ? 0 : mockPasskeyStore().get().length
    return { ...state.linked, passkeyCount }
  }

  return service
}

/** Dev helper for a manual check: end the mock session as if it expired. `onSessionExpired` listeners fire and the status is "expired". */
export function expireMockSession(): void {
  const state = mockAuthStore().get()
  if (state.status === "loggedIn") mockAuthStore().set({ ...state, status: "expired", expiresAt: null })
}
