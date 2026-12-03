/**
 * `auth` service: session, login (Google, Apple, email code, passkey), saved accounts, linked methods, logout.
 *
 * Build the live adapter on the headless Turnkey core methods in `@turnkey/react-wallet-kit` 1.9.0 (`ctx.turnkey()`):
 * `initOtp`, `verifyOtp`, `loginWithOtp`, `signUpWithOtp`, `loginWithPasskey`, `handleGoogleOauth`, `handleAppleOauth`,
 * `logout`. Do NOT use `src/providers/auth-provider.tsx` or `@turnkey/sdk-react` (its provider is not mounted).
 * Do not use `handleLogin` (Turnkey's own modal).
 *
 * Login cannot run locally (dummy Turnkey values). The mock adapter reproduces every login board state.
 * Never call a Gwei API with only a wallet address as identity. The account key is the Main wallet address.
 */
import { z } from "zod"

import type { Unsubscribe } from "../types"
import { addressSchema } from "../types"
import type { ServiceFactory } from "./context"

export const loginMethodSchema = z.enum(["passkey", "google", "apple", "email"])
export type LoginMethod = z.infer<typeof loginMethodSchema>

export const oauthProviderSchema = z.enum(["google", "apple"])
export type OAuthProvider = z.infer<typeof oauthProviderSchema>

export const sessionSchema = z.object({
  /** "loading": the Turnkey client is not ready. "expired": the session ended while the user was logged in (shows "Your session ended."). */
  status: z.enum(["loading", "loggedOut", "loggedIn", "expired"]),
  /** Turnkey user id. */
  userId: z.string().nullable(),
  /** The Main wallet address. Keys the watchlist, alerts and presets. */
  accountKey: addressSchema.nullable(),
  /** "zee". */
  displayName: z.string().nullable(),
  email: z.string().nullable(),
  method: loginMethodSchema.nullable(),
  /** ms. */
  expiresAt: z.number().nullable(),
})
export type Session = z.infer<typeof sessionSchema>

export const savedAccountSchema = z.object({
  /** Turnkey sub-organization id. */
  id: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  /** Decides which sign-in the row starts. */
  method: loginMethodSchema,
  /** ms. */
  lastUsed: z.number(),
})
export type SavedAccount = z.infer<typeof savedAccountSchema>

export const loginResultSchema = z.object({
  /** `true` opens Welcome. Both new and returning users are saved to the device. */
  isNewUser: z.boolean(),
  session: sessionSchema,
})
export type LoginResult = z.infer<typeof loginResultSchema>

export const emailCodeRequestSchema = z.object({
  otpId: z.string(),
  email: z.string(),
  /** ms. The code is valid for 5 minutes. */
  expiresAt: z.number(),
  /** ms. "Resend in 0:42" counts to this. 60 s (Turnkey allows 3 requests in 3 minutes). */
  resendAt: z.number(),
})
export type EmailCodeRequest = z.infer<typeof emailCodeRequestSchema>

/** The two "Setting up your account" steps of a new user. */
export type SignUpProgress = "verifying" | "creating" | "ready"

export const profileSchema = z.object({
  displayName: z.string(),
  email: z.string().nullable(),
  /** `true` for an Apple private relay address. The Settings board shows `noEmail`. */
  emailIsPrivateRelay: z.boolean(),
})
export type Profile = z.infer<typeof profileSchema>

export const linkedItemSchema = z.object({
  /** Turnkey provider id (for Google and Apple) or `null` (email). */
  id: z.string().nullable(),
  /** Email address, or the provider account label. */
  label: z.string().nullable(),
})

export const linkedMethodsSchema = z.object({
  google: linkedItemSchema.nullable(),
  apple: linkedItemSchema.nullable(),
  email: linkedItemSchema.nullable(),
  /** Passkeys count as a method for the "keep one method" rule. */
  passkeyCount: z.number().int(),
})
export type LinkedMethods = z.infer<typeof linkedMethodsSchema>

export type LoginAsSavedResult =
  | { kind: "loggedIn"; result: LoginResult }
  /** A saved email account: a code was sent. Show the code view. */
  | { kind: "needsCode"; request: EmailCodeRequest }

export interface AuthService {
  /**
   * The current session. Combine it with `subscribeSession` (the hook does).
   * Live source: `useTurnkey()` `session`, `user`, `clientState`, `authState` through `ctx.turnkey()` and the session marker
   * (`STORAGE_KEYS.sessionMarker`): a stored marker with `authState` "unauthenticated" means "expired".
   * Replaces `auth.isLoggedIn`, `auth.session()`.
   */
  getSession(): Promise<Session>

  /** Fires when the session changes (login, logout, expiry, refresh). */
  subscribeSession(listener: (session: Session) => void): Unsubscribe

  /** Saved accounts of this device, newest first, max 5. Live source: localStorage `STORAGE_KEYS.savedAccounts`. Both new and old record shapes are read. */
  listSavedAccounts(): Promise<SavedAccount[]>

  /**
   * Remove a saved account from this device. Returns the removed row, so the UI can call `restoreSavedAccount` within 5 s
   * (toast "zee removed from this device" and "Undo"). No confirm dialog. Not a Turnkey call.
   */
  removeSavedAccount(id: string): Promise<SavedAccount | null>
  restoreSavedAccount(account: SavedAccount): Promise<void>

  /**
   * Google or Apple. Desktop opens a popup. Safari and mobile use the redirect flow and return to `/auth/return`
   * (save `returnTo` in sessionStorage first: `STORAGE_KEYS.returnTo`).
   * Live source: `handleGoogleOauth({ openInPage: isSafari })`, `handleAppleOauth(...)` (headless popup, no kit modal).
   * Errors: `popup_blocked` ("Failed to open Google login window."), `popup_closed` ("Authentication window was closed."),
   * `offline`, `unavailable`. A closed window and a blocked window are neutral lines, not errors.
   */
  loginWithOAuth(provider: OAuthProvider, opts?: { returnTo?: string }): Promise<LoginResult>

  /**
   * Send a 6 digit code. Live source: `initOtp({ otpType: OtpType.Email, contact })`.
   * Needs Email OTP on the Turnkey auth proxy, 6 digits, numeric (dashboard).
   * Errors: `rate_limited` (3 requests per 3 minutes, `MAX_OTP_INITIATED_ERROR`), `invalid_input`, `offline`, `unavailable`.
   */
  requestEmailCode(email: string): Promise<EmailCodeRequest>

  /**
   * Check the code, then log in or sign up. An unknown email becomes a sign-up (a new user never sees an error).
   * Live source: `verifyOtp` then `loginWithOtp`, or `signUpWithOtp` when `subOrganizationId` is empty.
   * `onProgress` reports the two sign-up steps ("Setting up your account"). A failure keeps the step.
   * Errors: `invalid_code` (`INVALID_OTP_CODE`), `expired_code`, `setup_failed` (retry needs no new code: the token lives 1 hour),
   * `rate_limited`, `offline`.
   */
  verifyEmailCode(request: { otpId: string; email: string; code: string }, onProgress?: (step: SignUpProgress) => void): Promise<LoginResult>

  /**
   * "Log in with a passkey": discoverable credential, no email. Live source: `loginWithPasskey()`.
   * Never call `signUpWithPasskey`: a new user signs up with email, Google or Apple, then adds a passkey on Welcome.
   * Errors: `passkey_cancelled` ("Passkey cancelled.", neutral), `passkey_unsupported`, `unavailable`.
   */
  loginWithPasskey(): Promise<LoginResult>

  /**
   * "Log in as zee" for a saved account. Passkey: `loginWithPasskey`. Google and Apple: the OAuth call. Email: `requestEmailCode`
   * and the result `needsCode`. After a login, compare `session.organizationId` with `id`. A mismatch is a neutral line.
   */
  loginAsSaved(id: string): Promise<LoginAsSavedResult>

  /**
   * The result of a redirect OAuth flow. `/auth/return` calls it. Resolves when the SDK finished `completeRedirectOauth`.
   * Errors: same as `loginWithOAuth`. The error `detail.provider` ("google" or "apple") names the provider that started the flow.
   * Returns the `returnTo` path in `consumeReturnTo()`.
   * `onProgress("creating")` fires when the redirect turns out to be a sign-up ("Setting up your account" on `/auth/return`).
   */
  completeRedirect(onProgress?: (step: SignUpProgress) => void): Promise<LoginResult>

  /** The saved `returnTo` path, once. `null` when none. Live source: sessionStorage `STORAGE_KEYS.returnTo`. */
  consumeReturnTo(): Promise<string | null>

  /**
   * Log out. Calls `logout()`, clears the Turnkey key pair and the session marker, keeps saved accounts.
   * The UI then goes to `/markets` and shows the toast "You're logged out".
   */
  logout(): Promise<void>

  /**
   * Optional. `false` when the device is offline: the login overlay then shows "You’re offline. Log in when you’re back online."
   * and turns every action off. Live source: `navigator.onLine`. The mock reads the `offline` scenario.
   */
  isOnline?(): boolean

  /** Fires when a live session ends while the tab is open. Live source: the session marker in `ServicesProvider` (the Turnkey callback only fires from the timer). */
  onSessionExpired(listener: () => void): Unsubscribe

  /** Display name and email for Settings and the account menu. Live source: `user.userName`, `user.userEmail`. */
  getProfile(): Promise<Profile>

  /** Source of "zee". Live source: `updateUserName({ userName })` then `refreshUser()`. */
  updateDisplayName(name: string): Promise<Profile>

  /** Linked accounts for Settings. Live source: `user.oauthProviders` matched by `issuer` (accounts.google.com, appleid.apple.com), `user.userEmail`, `user.authenticators`. */
  getLinkedMethods(): Promise<LinkedMethods>

  /**
   * Connect Google or Apple. Live source: `handleGoogleOauth({ onOauthSuccess })` then `addOauthProvider({ providerName, oidcToken })`.
   * Errors: `already_linked` ("This Apple account is already linked to another Gwei account."), `popup_blocked`, `popup_closed`.
   */
  linkProvider(provider: OAuthProvider): Promise<LinkedMethods>

  /** Connect an email. Live source: `verifyOtp` then `updateUserEmail({ email, verificationToken })`. Errors: `invalid_code`, `expired_code`, `already_linked`. */
  linkEmail(request: { otpId: string; email: string; code: string }): Promise<LinkedMethods>

  /**
   * Disconnect a method. Live source: `removeOauthProviders({ providerIds })` or `removeUserEmail()`.
   * Enforce "at least one sign-in method must stay linked": count providers + email + passkeys.
   * Errors: `last_method`.
   */
  unlinkMethod(method: "google" | "apple" | "email"): Promise<LinkedMethods>
}

export type AuthServiceFactory = ServiceFactory<AuthService>
