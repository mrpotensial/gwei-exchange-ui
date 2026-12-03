/**
 * Auth fixtures (mock mode only). The people and the emails are the ones on G-Login and G-Settings (design-v2/docs/09-account.md).
 * Live mode never reads this file.
 */
import type { LinkedMethods, LoginMethod, Profile, SavedAccount } from "../contracts/auth"
import { createMockStore, type MockStore } from "../mock/_infra"
import { MOCK_MAIN_ADDRESS, scenarioFlags } from "./wallet"

const DAY = 24 * 60 * 60 * 1000

export const MOCK_EMAIL = "zee@example.com"
export const MOCK_NEW_USER_EMAIL = "new@example.com"
export const MOCK_USER_ID = "mock-user-zee"

export const MOCK_ACCOUNT_KEY = MOCK_MAIN_ADDRESS

export const MOCK_PROFILE: Profile = { displayName: "zee", email: MOCK_EMAIL, emailIsPrivateRelay: false }

/** Google and Email linked, Apple not linked, 3 passkeys (G-Settings `default`). */
export function mockLinked(passkeyCount = 3): LinkedMethods {
  return {
    google: { id: "mock-provider-google", label: null },
    apple: null,
    email: { id: null, label: MOCK_EMAIL },
    passkeyCount,
  }
}

/** G-Login `saved: true`: the "zee" tile (passkey) and the "monad.trader" row (Google). */
export function mockSavedAccounts(now = Date.now()): SavedAccount[] {
  return [
    { id: "mock-org-zee", name: "zee", email: MOCK_EMAIL, method: "passkey", lastUsed: now - 1 * DAY },
    { id: "mock-org-trader", name: "monad.trader", email: "trader@example.com", method: "google", lastUsed: now - 4 * DAY },
  ]
}

/** `many-saved`: 3 saved accounts (G-Login `other: true`). */
export function mockManySavedAccounts(now = Date.now()): SavedAccount[] {
  return [...mockSavedAccounts(now), { id: "mock-org-nads", name: "nads.fan", email: "nads@example.com", method: "email", lastUsed: now - 9 * DAY }]
}

// ---------------------------------------------------------------------------------------------------------------
// Scenario and state
// ---------------------------------------------------------------------------------------------------------------
export interface MockAuthState {
  status: "loggedOut" | "loggedIn" | "expired"
  method: LoginMethod | null
  /** The email of the session. For a new user it is the email that the user typed. */
  email: string | null
  displayName: string | null
  saved: SavedAccount[]
  linked: Omit<LinkedMethods, "passkeyCount">
  isNewUser: boolean
  /** ms. */
  expiresAt: number | null
}

/**
 * Flags that leave the user logged out. Any other scenario of the service `auth` starts logged in as "zee".
 * The default scenario is `loggedIn`, because every board that shows a user needs one. (The catalogue made `default` logged out.)
 */
const LOGGED_OUT_FLAGS = [
  "loggedout",
  "returning",
  "newdevice",
  "manysaved",
  "emailcode",
  "newuser",
  "wrongcode",
  "expiredcode",
  "setupfail",
  "setuphold",
  "verifyhold",
  "ratelimited",
  "oauthpending",
  "popupblocked",
  "blocked",
  "popupclosed",
  "closed",
  "passkeycancelled",
  "offline",
  "returnsigning",
  "returnnew",
  "returnnewhold",
  "returnerror",
] as const

/**
 * The mock auth store. Created at the first call, not at module load (the scenario comes from localStorage).
 *
 * Scenarios (service `auth`), one or more joined with "+":
 *   State at load:   `loggedIn` (default), `loggedOut` and `returning` (2 saved accounts), `newDevice` (no saved account),
 *                    `manySaved` (3), `expired` (Welcome back, "Your session ended."), `newUser` (every login is a sign-up),
 *                    `welcome` (logged in as the new account "new@example.com": the "Your account is ready" board).
 *   Login behaviour: `emailCode` (any 6 digit code works), `wrongCode`, `expiredCode`, `setupFail`, `setupHold` (a sign-up stays on
 *                    "Creating your wallet"), `verifyHold` (stays on "Checking code"), `rateLimited`, `oauthPending`,
 *                    `blocked` (popup blocked), `popupClosed`, `passkeyCancelled`, `offline`,
 *                    `returnSigning`, `returnNew`, `returnNewHold` (stays on "Setting up your account"), `returnError` (the OAuth return screen; add `returnApple` for the Apple wording).
 *   Settings:        `noEmail` (Apple private relay: the profile shows the relay address), `linkedLoading` (the linked methods never load), `onlyMethod`, `linkError`.
 *   Standard:        `loading`, `error`.
 * Kebab case works too: `wrong-code`, `popup-blocked`, `new-user`.
 */
export function mockAuthStore(): MockStore<MockAuthState> {
  return createMockStore<MockAuthState>("auth.state", () => {
    const flags = scenarioFlags("auth")
    const loggedOutBase = LOGGED_OUT_FLAGS.some((f) => flags.has(f))
    const status: MockAuthState["status"] = flags.has("expired") ? "expired" : loggedOutBase ? "loggedOut" : "loggedIn"
    const now = Date.now()
    let saved: SavedAccount[] = mockSavedAccounts(now)
    if (flags.has("newdevice") || flags.has("newuser") || flags.has("welcome")) saved = []
    if (flags.has("manysaved")) saved = mockManySavedAccounts(now)
    let linked: MockAuthState["linked"] = { google: mockLinked().google, apple: mockLinked().apple, email: mockLinked().email }
    if (flags.has("onlymethod")) linked = { google: mockLinked().google, apple: null, email: null }
    const fresh = flags.has("welcome")
    return {
      status,
      method: status === "loggedIn" ? (fresh ? "email" : "passkey") : null,
      email: status === "loggedIn" ? (fresh ? MOCK_NEW_USER_EMAIL : MOCK_EMAIL) : null,
      displayName: status === "loggedIn" ? (fresh ? "new" : "zee") : null,
      saved,
      linked,
      isNewUser: false,
      expiresAt: status === "loggedIn" ? now + 15 * 60 * 1000 : null,
    }
  })
}
