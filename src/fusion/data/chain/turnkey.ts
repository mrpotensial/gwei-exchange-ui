/**
 * Turnkey helpers shared by the `auth`, `passkey` and `wallet` live adapters:
 * waiting for provider state, error mapping, create-sub-org params and the device stores.
 *
 * Rules:
 * - Only headless core methods of `@turnkey/react-wallet-kit` 1.9.0. No kit modal (its CSS cannot load here).
 * - No call that needs the parent org API key. No server action.
 * - Every storage access is wrapped: storage can be blocked or empty. Nothing here may throw because of it.
 */
import { SAVED_ACCOUNTS_MAX, STORAGE_KEYS } from "../../lib/constants"
import type { SavedAccount } from "../contracts/auth"
import type { AdapterContext, TurnkeyHandle } from "../contracts/context"
import { ServiceError, isServiceError, isAddress, type Address, type ServiceErrorCode } from "../types"

export type TurnkeyUser = NonNullable<TurnkeyHandle["user"]>
export type LoginMethodName = SavedAccount["method"]

/** Keys of this file only. `STORAGE_KEYS` in `lib/constants.ts` holds the shared ones. */
export const DEVICE_KEYS = {
  /** localStorage. `{ id, method }`: how the last login of this device signed in. */
  authMethod: "fusion:auth-method",
  /** localStorage. `{ [accountKey]: activeAddress }`: the active wallet of each account on this device. */
  activeByAccount: "fusion:active-wallet-by-account",
  /** sessionStorage. `{ action, method, at }`: set by `recordAuthenticationResult` for the OAuth redirect return. */
  authResult: "fusion:auth-result",
  /** sessionStorage. `{ provider }`: the OAuth provider of a redirect that is in progress. */
  authPending: "fusion:auth-pending",
} as const

// ---------------------------------------------------------------------------------------------------------------
// Provider state
// ---------------------------------------------------------------------------------------------------------------
export function isClientReady(tk: TurnkeyHandle): boolean {
  return String(tk.clientState) === "ready"
}

export function isAuthenticated(tk: TurnkeyHandle): boolean {
  return String(tk.authState) === "authenticated"
}

/**
 * Wait until `read()` returns a value other than `null`, `undefined` or `false`.
 * Re-checks on every Turnkey change, every identity change and every 100 ms (the provider commits state in an effect).
 * Rejects with `timeout` after `timeoutMs`.
 */
export function waitFor<T>(ctx: AdapterContext, read: () => T | null | undefined | false, timeoutMs = 15_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let done = false
    const finish = (fn: () => void) => {
      if (done) return
      done = true
      clearInterval(timer)
      clearTimeout(deadline)
      offTurnkey()
      offIdentity()
      fn()
    }
    const check = () => {
      let value: T | null | undefined | false
      try {
        value = read()
      } catch (error) {
        return finish(() => reject(error))
      }
      if (value !== null && value !== undefined && value !== false) finish(() => resolve(value as T))
    }
    const offTurnkey = ctx.onTurnkeyChange(check)
    const offIdentity = ctx.identity.subscribe(check)
    const timer = setInterval(check, 100)
    const deadline = setTimeout(() => finish(() => reject(new ServiceError("timeout", "Timed out waiting for the session.", { retryable: true }))), timeoutMs)
    check()
  })
}

/**
 * Wait for the Turnkey client. With dummy dashboard values the client reports "error" or never gets ready: both are `unavailable`.
 * An "error" state fails at once, so a login button does not wait 8 s for nothing.
 */
export async function waitForReady(ctx: AdapterContext, timeoutMs = 8_000): Promise<TurnkeyHandle> {
  const unavailable = () => new ServiceError("unavailable", "Sign-in is not available right now.", { retryable: true })
  try {
    return await waitFor(
      ctx,
      () => {
        const tk = ctx.turnkey()
        if (String(tk.clientState) === "error") throw unavailable()
        return isClientReady(tk) ? tk : null
      },
      timeoutMs,
    )
  } catch {
    throw unavailable()
  }
}

/** Wait until the identity store says "loggedIn" (the provider has the session and the wallets). */
export function waitForLogin(ctx: AdapterContext, timeoutMs = 20_000): Promise<void> {
  return waitFor(ctx, () => (ctx.identity.get().status === "loggedIn" ? true : null), timeoutMs).then(() => undefined)
}

// ---------------------------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------------------------
export type TurnkeyErrorContext = "login" | "otp" | "oauth" | "passkey-login" | "passkey-add" | "link" | "import" | "export" | "wallet" | "profile"

function readCode(error: unknown): string {
  if (typeof error !== "object" || error === null) return ""
  const code = (error as { code?: unknown }).code
  return typeof code === "string" ? code : ""
}

function collectText(error: unknown): string {
  const parts: string[] = []
  let current: unknown = error
  for (let depth = 0; depth < 4 && current; depth += 1) {
    if (current instanceof Error) {
      parts.push(current.name, current.message)
      current = (current as { cause?: unknown }).cause
    } else if (typeof current === "string") {
      parts.push(current)
      break
    } else {
      break
    }
  }
  return parts.join(" ").toLowerCase()
}

function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false
}

/**
 * Map any Turnkey, WebAuthn or network error to a `ServiceError` code. One place. The match is by `error.code`
 * (`TurnkeyErrorCodes`) and by text, because the kit throws plain `Error` for the OAuth popup.
 * Not verified against a live org: which code a cancelled passkey prompt returns. Every passkey failure in a passkey
 * context maps to the neutral `passkey_cancelled`, so the user sees "Try again" in both cases.
 */
export function mapTurnkeyError(error: unknown, context: TurnkeyErrorContext = "login"): ServiceError {
  if (isServiceError(error)) return error as ServiceError
  const code = readCode(error)
  const text = collectText(error)
  const make = (c: ServiceErrorCode, message: string, retryable?: boolean) => new ServiceError(c, message, { cause: error, retryable })

  if (/failed to open .* login window/.test(text)) return make("popup_blocked", "The browser blocked the sign-in window.")
  if (/authentication window was closed/.test(text)) return make("popup_closed", "The sign-in window was closed.")

  if (code === "MAX_OTP_INITIATED_ERROR" || /too many (otp|requests|attempts)|rate limit|\b429\b/.test(text)) return make("rate_limited", "Too many codes were requested. Wait and try again.")
  if (code === "INVALID_OTP_CODE") return make("invalid_code", "That code is wrong.")
  if (code === "VERIFY_OTP_ERROR") {
    if (/expired|attempts|too many/.test(text)) return make("expired_code", "That code has expired.")
    return make("invalid_code", "That code is wrong.")
  }

  const passkeyContext = context === "passkey-login" || context === "passkey-add"
  if (/not supported|publickeycredential|webauthn is not|navigator\.credentials/.test(text) && passkeyContext) return make("passkey_unsupported", "This browser has no passkey support.")
  if (
    code === "SELECT_PASSKEY_CANCELLED" ||
    code === "USER_CANCELED" ||
    /notallowederror|aborterror|operation either timed out or was not allowed|user cancel|cancelled|canceled/.test(text) ||
    (passkeyContext && (code === "PASSKEY_LOGIN_AUTH_ERROR" || code === "CREATE_PASSKEY_ERROR" || code === "ADD_PASSKEY_ERROR" || code === "PASSKEY_SIGNUP_AUTH_ERROR"))
  ) {
    return make("passkey_cancelled", "The passkey request was cancelled.")
  }

  if (code === "ACCOUNT_ALREADY_EXISTS" || /already (exists|linked|in use|associated)/.test(text)) return make("already_linked", "This account is already linked.")
  if (code === "SESSION_EXPIRED" || code === "NO_SESSION_FOUND" || code === "UNAUTHORIZED") return make("unauthenticated", "Log in to continue.")

  if (context === "import" && (code === "IMPORT_WALLET_ERROR" || /mnemonic|invalid .*(phrase|bundle|key)|checksum|word/.test(text))) {
    return make("invalid_secret", "That phrase or key is not valid.", false)
  }

  if (code === "NETWORK_ERROR" || code === "TIMEOUT" || code === "SERVICE_UNAVAILABLE" || code === "GATEWAY_TIMEOUT" || /failed to fetch|networkerror|load failed|network request failed/.test(text)) {
    return isOffline() ? make("offline", "You are offline.") : make("unavailable", "Could not reach Turnkey.")
  }
  if (
    code === "AUTH_METHOD_NOT_ENABLED" ||
    code === "CLIENT_NOT_INITIALIZED" ||
    code === "CONFIG_NOT_INITIALIZED" ||
    code === "INVALID_CONFIGURATION" ||
    code === "FEATURE_NOT_ENABLED" ||
    code === "INITIALIZE_CLIENT_ERROR"
  ) {
    return make("unavailable", "This sign-in method is not available.")
  }
  const message = error instanceof Error && error.message ? error.message : "Something went wrong."
  return make("unknown", message)
}

// ---------------------------------------------------------------------------------------------------------------
// Device storage (all wrapped)
// ---------------------------------------------------------------------------------------------------------------
function local(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

function session(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage
  } catch {
    return null
  }
}

function readJson<T>(storage: Storage | null, key: string): T | null {
  try {
    const raw = storage?.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeJson(storage: Storage | null, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value))
  } catch {
    /* storage is blocked or full: the value stays in memory of the caller only */
  }
}

function remove(storage: Storage | null, key: string): void {
  try {
    storage?.removeItem(key)
  } catch {
    /* ignore */
  }
}

// Saved accounts ------------------------------------------------------------------------------------------------
interface LegacySavedAccount {
  email: string
  lastUsed: string
  username?: string
}

function localPart(email: string): string {
  const at = email.indexOf("@")
  return at > 0 ? email.slice(0, at) : email
}

function normaliseSaved(raw: unknown): SavedAccount | null {
  if (typeof raw !== "object" || raw === null) return null
  const r = raw as Record<string, unknown>
  // New shape.
  if (typeof r.id === "string" && typeof r.name === "string" && typeof r.method === "string") {
    const method = ["passkey", "google", "apple", "email"].includes(r.method) ? (r.method as LoginMethodName) : "email"
    return { id: r.id, name: r.name, email: typeof r.email === "string" ? r.email : null, method, lastUsed: typeof r.lastUsed === "number" ? r.lastUsed : Date.parse(String(r.lastUsed)) || 0 }
  }
  // v1 shape (`src/lib/saved-accounts.ts`): the email is the only key and the login method was always the email code.
  if (typeof r.email === "string" && r.email) {
    const old = r as unknown as LegacySavedAccount
    return { id: `legacy:${old.email}`, name: old.username || localPart(old.email), email: old.email, method: "email", lastUsed: Date.parse(old.lastUsed) || 0 }
  }
  return null
}

/** Saved accounts of this device, newest first, at most `SAVED_ACCOUNTS_MAX`. Reads the v1 and the v2 record shape. */
export function readSavedAccounts(): SavedAccount[] {
  const raw = readJson<unknown[]>(local(), STORAGE_KEYS.savedAccounts)
  if (!Array.isArray(raw)) return []
  return raw
    .map(normaliseSaved)
    .filter((a): a is SavedAccount => a !== null)
    .sort((a, b) => b.lastUsed - a.lastUsed)
    .slice(0, SAVED_ACCOUNTS_MAX)
}

export function writeSavedAccounts(accounts: readonly SavedAccount[]): void {
  writeJson(local(), STORAGE_KEYS.savedAccounts, [...accounts].sort((a, b) => b.lastUsed - a.lastUsed).slice(0, SAVED_ACCOUNTS_MAX))
}

/** Add or replace an account. A v1 record with the same email goes away, so the account shows once. */
export function upsertSavedAccount(account: SavedAccount): SavedAccount[] {
  const next = readSavedAccounts().filter((a) => a.id !== account.id && !(account.email && a.id.startsWith("legacy:") && a.email === account.email))
  next.push(account)
  writeSavedAccounts(next)
  return readSavedAccounts()
}

export function removeSavedAccountById(id: string): SavedAccount | null {
  const all = readSavedAccounts()
  const hit = all.find((a) => a.id === id) ?? null
  if (hit) writeSavedAccounts(all.filter((a) => a.id !== id))
  return hit
}

// Last login method ----------------------------------------------------------------------------------------------
export function writeAuthMethod(id: string, method: LoginMethodName): void {
  writeJson(local(), DEVICE_KEYS.authMethod, { id, method })
}

export function readAuthMethod(id: string | null | undefined): LoginMethodName | null {
  const stored = readJson<{ id?: string; method?: string }>(local(), DEVICE_KEYS.authMethod)
  if (stored && id && stored.id === id && ["passkey", "google", "apple", "email"].includes(String(stored.method))) return stored.method as LoginMethodName
  return null
}

export function clearAuthMethod(): void {
  remove(local(), DEVICE_KEYS.authMethod)
}

// Wallet names and the active wallet ----------------------------------------------------------------------------
/** Device names, keyed by lower-case address. */
export function readWalletNames(): Record<string, string> {
  const raw = readJson<Record<string, unknown>>(local(), STORAGE_KEYS.walletNames)
  const out: Record<string, string> = {}
  if (raw && typeof raw === "object") for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && v.trim()) out[k.toLowerCase()] = v
  return out
}

export function writeWalletName(address: string, name: string): void {
  writeJson(local(), STORAGE_KEYS.walletNames, { ...readWalletNames(), [address.toLowerCase()]: name })
}

/**
 * The active wallet of an account on this device. `STORAGE_KEYS.activeWallet` holds the last address as a plain string
 * (`ServicesProvider` reads it). The per-account map restores the right wallet when a second account logs in on the same device.
 */
export function readActiveAddress(accountKey: Address | null): Address | null {
  const map = readJson<Record<string, string>>(local(), DEVICE_KEYS.activeByAccount)
  const mapped = accountKey && map ? map[accountKey.toLowerCase()] : undefined
  if (mapped && isAddress(mapped)) return mapped
  try {
    const raw = local()?.getItem(STORAGE_KEYS.activeWallet)
    if (!raw) return null
    const value = raw.startsWith('"') ? (JSON.parse(raw) as string) : raw
    return isAddress(value) ? value : null
  } catch {
    return null
  }
}

export function writeActiveAddress(accountKey: Address | null, address: Address): void {
  try {
    local()?.setItem(STORAGE_KEYS.activeWallet, address)
  } catch {
    /* ignore */
  }
  if (accountKey) {
    const map = readJson<Record<string, string>>(local(), DEVICE_KEYS.activeByAccount) ?? {}
    writeJson(local(), DEVICE_KEYS.activeByAccount, { ...map, [accountKey.toLowerCase()]: address })
  }
}

// Return path (OAuth redirect) -----------------------------------------------------------------------------------
export function saveReturnTo(path: string | undefined): void {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return
  try {
    session()?.setItem(STORAGE_KEYS.returnTo, path)
  } catch {
    /* ignore */
  }
}

export function takeReturnTo(): string | null {
  try {
    const value = session()?.getItem(STORAGE_KEYS.returnTo) ?? null
    session()?.removeItem(STORAGE_KEYS.returnTo)
    return value && value.startsWith("/") && !value.startsWith("//") ? value : null
  } catch {
    return null
  }
}

// Authentication result ------------------------------------------------------------------------------------------
export interface AuthenticationResult {
  action: "LOGIN" | "SIGNUP"
  method: "otp" | "passkey" | "wallet" | "oauth"
}

/**
 * Store the result of a login for the redirect return. Wire it into `TurnkeyProvider callbacks.onAuthenticationSuccess`
 * (`({ action, method }) => recordAuthenticationResult({ action, method })`) and `completeRedirect()` knows a new user for sure.
 * Without it, `completeRedirect()` guesses from the age of the account.
 */
export function recordAuthenticationResult(result: AuthenticationResult): void {
  writeJson(session(), DEVICE_KEYS.authResult, { ...result, at: Date.now() })
}

export function takeAuthenticationResult(maxAgeMs = 5 * 60_000): AuthenticationResult | null {
  const stored = readJson<AuthenticationResult & { at?: number }>(session(), DEVICE_KEYS.authResult)
  remove(session(), DEVICE_KEYS.authResult)
  if (!stored || typeof stored.at !== "number" || Date.now() - stored.at > maxAgeMs) return null
  return { action: stored.action === "SIGNUP" ? "SIGNUP" : "LOGIN", method: stored.method }
}

/** Remember which provider an OAuth redirect started, so `completeRedirect()` can save the right login method. */
export function savePendingProvider(provider: "google" | "apple"): void {
  writeJson(session(), DEVICE_KEYS.authPending, { provider })
}

export function takePendingProvider(): "google" | "apple" | null {
  const stored = readJson<{ provider?: string }>(session(), DEVICE_KEYS.authPending)
  remove(session(), DEVICE_KEYS.authPending)
  return stored?.provider === "google" || stored?.provider === "apple" ? stored.provider : null
}

// ---------------------------------------------------------------------------------------------------------------
// Profile helpers
// ---------------------------------------------------------------------------------------------------------------
/** The name every sign-up got before Fusion (`src/config/turnkey.ts`). It is not a person's name. */
const LEGACY_USER_NAME = "Gwei Exchange User"

/** "zee". The user name, or the start of the email when the name is empty or the old constant. `null` when neither exists. */
export function displayNameOf(user: Pick<TurnkeyUser, "userName" | "userEmail"> | null | undefined): string | null {
  if (!user) return null
  const name = (user.userName ?? "").trim()
  if (name && name !== LEGACY_USER_NAME) return name
  const email = (user.userEmail ?? "").trim()
  // An Apple private relay address starts with random letters. It is not a name.
  return email && !isPrivateRelayEmail(email) ? localPart(email) : null
}

export const APPLE_RELAY_DOMAIN = "privaterelay.appleid.com"

export function isPrivateRelayEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${APPLE_RELAY_DOMAIN}`)
}

/** Claims of an OIDC token. Display only (a name for the sub-org). Turnkey checks the token itself. */
export function decodeJwtClaims(token: string): { name?: string; email?: string; given_name?: string } {
  try {
    const part = token.split(".")[1]
    if (!part) return {}
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="))
    const bytes = Uint8Array.from(json, (c) => c.charCodeAt(0))
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
    return {
      name: typeof claims.name === "string" ? claims.name : undefined,
      email: typeof claims.email === "string" ? claims.email : undefined,
      given_name: typeof claims.given_name === "string" ? claims.given_name : undefined,
    }
  } catch {
    return {}
  }
}

/**
 * The sub-org of a new user: one wallet called "Main wallet" with one Ethereum account at `m/44'/60'/0'/0/0`,
 * and a user name that is a person's name instead of the old constant.
 */
export function subOrgParams(input: { userName: string }) {
  return {
    userName: input.userName,
    customWallet: {
      walletName: "Main wallet",
      walletAccounts: [
        {
          curve: "CURVE_SECP256K1" as const,
          pathFormat: "PATH_FORMAT_BIP32" as const,
          path: "m/44'/60'/0'/0/0",
          addressFormat: "ADDRESS_FORMAT_ETHEREUM" as const,
        },
      ],
    },
  }
}

/** The OAuth redirect flow (the page leaves and comes back) for Safari and touch devices. Popups fail or confuse there. */
export function shouldUseRedirectFlow(): boolean {
  if (typeof navigator === "undefined" || typeof window === "undefined") return false
  const ua = navigator.userAgent
  const isSafari = /safari/i.test(ua) && !/chrome|chromium|crios|fxios|android|edg/i.test(ua)
  const isMobile = /iphone|ipad|ipod|android|mobile/i.test(ua)
  return isSafari || isMobile
}
