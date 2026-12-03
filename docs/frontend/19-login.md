# 19. Login

The login unit lets a user log in or sign up. It shows "Welcome back" after a session ends. It also shows the first screen of a new account. It owns the login overlay, the Welcome overlay and the page `/auth/return`. Every user with no session sees these parts. Other pages open the login overlay with `openLogin()`.
Linear ticket: STE-80. The board specs are in `design-v2/docs/09-account.md` (the login, return and Welcome boards) and `design-v2/docs/10-global.md` (N-Global-LoggedOut and N-Global-LogoutLanding). This phase builds the frontend only. No backend or contract work is in scope.

## Routes

The unit owns one page route. The login and Welcome overlays are not routes. The shell mounts them in `OverlayHost`.

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/auth/return` | `src/app/(fusion)/auth/return/page.tsx` | N-Account-OAuth-Return | N-Account-OAuth-Return-Mobile |
| Login overlay (`openLogin()`) | `src/fusion/sections/login/overlays.tsx` | G-Login and 8 visible copies | G-Login-Mobile and 8 visible copies |
| Welcome overlay (`overlays.open("welcome")`) | `src/fusion/sections/login/overlays.tsx` | N-Account-Welcome | N-Account-Welcome-Mobile |
| Session ended (`reason: "expired"`) | `src/fusion/sections/login/LoginView.tsx` | N-Global-LoggedOut | N-Global-LoggedOut-Mobile |
| Log out | `src/fusion/shell/account.ts` (`useLogout`) | N-Global-LogoutLanding | N-Global-LogoutLanding-Mobile |

The log out flow belongs to the global unit. It calls `logout()`, opens `/markets` and shows a toast that confirms the end of the session. The toast has a close icon and no countdown bar. The login unit only checks the result.

## Components

| Component | File | What it does |
|---|---|---|
| `LoginOverlay` | `sections/login/overlays.tsx` | Reads the saved accounts and the online state. Shows `LoginView`. Opens Welcome after a sign-up. |
| `WelcomeOverlay` | `sections/login/overlays.tsx` | Shows "Your account is ready", the wallet address with "Copy", "Add a passkey" and "Continue". |
| `AuthReturnPage` | `sections/login/index.tsx` | Runs `completeRedirect()` and shows `ReturnView`. Then it opens Markets or Welcome. |
| `ReturnView` | `sections/login/index.tsx` | Shows the three states of `/auth/return`: `signing`, `newUser` and `error`. Each state has a visible heading in the centre of the page. It has no data. |
| `LoginView` | `sections/login/LoginView.tsx` | Chooses the view: session ended, Return layout, first-visit form, method panel, code or setup. |
| `useLoginMachine` | `sections/login/machine.ts` | Holds the UI steps and calls the auth hooks. It drops a late answer from an old attempt. |
| `OverlayFrame` | `sections/login/frame.tsx` | Draws a 440 px dialog from 1024 px and a bottom sheet below it. Both move the focus to the overlay when it opens. |
| `SavedTile`, `SavedRow` | `sections/login/parts.tsx` | Show a saved account. The tile has "Log in as <name>". The row has the remove icon. |
| `ProviderButtons`, `EmailField`, `OrDivider` | `sections/login/parts.tsx` | Draw the white Google and Apple buttons, the email field and the "or" line. |
| `OtpInput` | `sections/login/parts.tsx` | Draws 6 boxes over one numeric input. Paste and `one-time-code` autofill work. |
| `SetupSteps` | `sections/login/parts.tsx` | Draws "Creating your account" and "Creating your wallet". Each step has a done, active, later or failed mark. |
| `PanelMark`, `PanelLine`, `Note`, `OfflineLine`, `UndoBar`, `TermsLine`, `TextButton` | `sections/login/parts.tsx` | Draw the lines, the marks and the grey text button of the boards. |
| `MethodIconPill` | `sections/login/compact.tsx` | Draws the 32 px mark at the end of the session ended card. |

### Exports for other units

| Export | File | Used by |
|---|---|---|
| `LoginOverlay`, `WelcomeOverlay` | `sections/login/overlays.tsx` | `OverlayHost` |
| `AuthReturnPage` | `sections/login/index.tsx` | `src/app/(fusion)/auth/return/page.tsx` |

Props of the overlays are `LoginOverlayProps` and `WelcomeOverlayProps` in `src/fusion/state/overlays.ts`. They did not change.

## Data

The unit reads and writes only through hooks in `src/fusion/data/hooks/auth.ts`, `passkey.ts` and `wallet.ts`. Live mode uses the headless Turnkey methods and no kit modal.

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Saved accounts | `auth.listSavedAccounts()` | live | Local key `gwei_exchange_saved_accounts` |
| Remove, "Undo" | `auth.removeSavedAccount()`, `restoreSavedAccount()` | live | Same local key. The delete is at once. "Undo" restores the row within 5 s. |
| "Continue with Google" or "Apple" | `auth.loginWithOAuth(provider)` | live | `handleGoogleOauth`, `handleAppleOauth`. Safari and touch devices use the redirect to `/auth/return`. |
| "Continue" (email) | `auth.requestEmailCode(email)` | live | `initOtp`. Needs Email OTP on the Turnkey auth proxy. |
| 6 digit code | `auth.verifyEmailCode(request, onProgress)` | live | `verifyOtp`, then `loginWithOtp` or `signUpWithOtp` |
| "Log in with a passkey" | `auth.loginWithPasskey()` | live | `loginWithPasskey()` with no argument |
| "Log in as <name>" | `auth.loginAsSaved(id)` | live | The method of the saved account |
| Offline line | `auth.isOnline()` through `useAuthOnline()` | live | `navigator.onLine` and the browser events |
| Return screen | `auth.completeRedirect(onProgress)` | live | Finishes `completeRedirectOauth` |
| Return path | `auth.consumeReturnTo()` | live | Session storage |
| Session ended | `useSession()` and `useSessionExpired()` | live | The session marker. `SystemEffects` opens the overlay. |
| "Add a passkey" (Welcome) | `passkey.add()` through `useAddPasskey()` | live | `addPasskey` |
| Wallet address (Welcome) | `wallet.getActive()` | live | The active wallet of the session |

Contract changes of this unit are additive. `auth.isOnline?()` is a new optional method. `auth.completeRedirect(onProgress?)` has a new optional argument. A redirect error has `detail.provider` when the user started a sign-in. It has no `detail` when the user opens the page directly. The mock has new scenarios.

## States

Set the mode and the scenario in local storage before the page loads. All mock: `localStorage["fusion:data"] = {"*":"mock"}`. Scenario: `localStorage["fusion:scenario"] = {"auth":"<scenario>"}`. Join scenarios with `+`. Open the overlay on any page with `?__overlay=login`. Add `&__props={"expired":true}` for props.

| State | How to see it | Board |
|---|---|---|
| Return layout (`saved: true`) | Scenario `loggedOut`, then select "Log in" | G-Login, G-Login-Mobile |
| First visit (`saved: false`) | Scenario `newDevice` | N-Account-Login-First and `-Mobile` |
| `other: true` | Scenario `manySaved`, then select "Use another account" | G-Login |
| `removed` | Scenario `loggedOut`, then select the x on "monad.trader" | G-Login |
| `step: code` | Scenario `newDevice+emailCode`. Type an email, then select "Continue". Type 3 digits. | N-Account-Login-Email and `-Mobile` |
| `step: wrong` | Scenario `newDevice+wrongCode`. Type 6 digits. | N-Account-Login-WrongCode and `-Mobile` |
| `step: expired` | Scenario `newDevice+expiredCode`. Type 6 digits. | G-Login |
| `step: verifying` | Scenario `newDevice+emailCode+verifyHold`. Type 6 digits. | G-Login |
| `step: resent` | In `step: wrong`, select "Resend code". | G-Login |
| `resendError` | Scenario `newDevice+emailCode+wrongCode+resendLimited`. Type 6 digits, then select "Resend code". | No board. Copy is in the open items. |
| `step: setup` | Scenario `newUser+emailCode+setupHold`. Type an email and 6 digits. | N-Account-Login-Setup and `-Mobile` |
| `step: setupFail` | Scenario `newUser+emailCode+setupFail`. Type an email and 6 digits. The first step fails and the second stays a grey dot. | G-Login, N-Account-Login-Setup |
| `auth: passkey` | Select "Log in as zee" in the Return layout. | G-Login |
| `auth: cancelled` | Scenario `newDevice+passkeyCancelled`. Select "Log in with a passkey". | G-Login |
| `auth: oauth` | Scenario `newDevice+oauthPending`. Select "Continue with Google". | N-Account-Login-Google and `-Mobile` |
| `auth: blocked` | Scenario `newDevice+blocked`. Select "Continue with Google". | N-Account-Login-Blocked and `-Mobile` |
| `auth: closed` | Scenario `newDevice+popupClosed`. Select "Continue with Google". | G-Login |
| `expired: true` (Return layout) | Scenario `loggedOut`, and `?__overlay=login&__props={"expired":true}` | N-Account-Login-Expired and `-Mobile` |
| Session ended dialog | Scenario `expired` on any page | N-Global-LoggedOut and `-Mobile` |
| `offline: true` | Scenario `loggedOut+offline` | N-Account-Login-Offline and `-Mobile` |
| `/auth/return`, `mode: signing` | Scenario `loggedOut+returnSigning` and open `/auth/return` | N-Account-OAuth-Return and `-Mobile` |
| `/auth/return`, `mode: newUser` | Scenario `loggedOut+returnNewHold` and open `/auth/return`. `returnNewHold` alone is enough. Without it the new user lands on Markets and sees Welcome. | N-Account-OAuth-Return and `-Mobile` |
| `/auth/return`, `mode: error` | Scenario `loggedOut+returnError` and open `/auth/return`. Add `returnApple` for Apple. | N-Account-OAuth-Return and `-Mobile` |
| `/auth/return`, `mode: error`, no provider | Scenario `loggedOut+returnError+returnNone` and open `/auth/return`. The user opens the page with no sign-in started. | No board. Copy is in the open items. |
| `step: ready` (Welcome) | Scenario `welcome` and `?__overlay=welcome&__props={"isNewUser":true}` | N-Account-Welcome and `-Mobile` |
| `passkeyAdded: true` | In Welcome, select "Add a passkey". | N-Account-Welcome |
| `step: landing` | In Welcome, select "Continue". Markets shows the toast "Wallet ready". | N-Account-Welcome |
| Logout landing | Scenario `loggedIn`. Open the account menu. Select "Log out". | N-Global-LogoutLanding and `-Mobile` |

The boards `hidden: true` and `testnet: true` of Welcome belong to the shell. The account pill and the network chip draw them.

## Backend integration

1. Turn on Email OTP on the Turnkey auth proxy. Set the code length to 6 and the code type to numeric in the Turnkey dashboard. The code view expects 6 digits.
2. Register `https://<your domain>/auth/return` as the OAuth redirect in Google Cloud and in the Apple Developer console. Set the same value in `src/config/turnkey.ts`.
3. Set `NEXT_PUBLIC_FUSION_DATA` so that `auth` is `live`. The default is `live` already. Test with a real Turnkey organization: the local dummy values never make the client ready.
4. Check the passkey domain. The domain of the site must match the passkey domain that Turnkey has.
5. Publish the Terms and Privacy pages. Then set `NEXT_PUBLIC_LINK_TERMS` and `NEXT_PUBLIC_LINK_PRIVACY` (`LEGAL_LINKS` in `src/fusion/shell/links.ts`).
6. Decide the migration for users who signed in with Facebook or Discord before you remove those buttons. The new login has no such button.

## Rules

- One amber button in each view. `SavedTile` has it in the Return layout. The form has it ("Continue") when no saved account shows. `SetupView` has it ("Try again") after a failure.
- `Note` and `PanelLine` draw errors in red with a warning icon. A closed window and a cancelled passkey are neutral lines.
- A new user never sees an error for an unknown email. `verifyEmailCode` signs the user up and `SetupView` shows the two steps.
- Remove has no confirm step. `useLoginMachine.remove()` deletes at once and shows `UndoBar` for 5 s.
- The overlay says "account" until the account exists. Welcome is the only place that says "wallet".
- The login methods are Google, Apple, email code and passkey. There is no Facebook, Discord or username.
- A login that finishes always calls `onLoggedIn`, also when the user closed the overlay. A new user opens Welcome. A user who comes back stays on the page, or goes to `returnTo`.
- "Continue" in Welcome, and its close icon, go to Markets and show the toast "Wallet ready" with "Deposit". The toast closes after 6 s.
- Offline: the notice tells the user to log in after the connection returns. The sign-in controls are off.
- The overlay is a dialog from 1024 px and a sheet below it. Nothing scrolls on 1440 x 900 and 390 x 844.
- The sheet does not focus itself in the kit (vaul). `OverlayFrame` focuses the sheet when it mounts, so Tab and Shift+Tab stay inside. The dialog does the same with `focusFrame`.
- While the login overlay is open, the page buttons and links with `bg-fu-amber` turn grey. They use `--chip` (`#1E1E26`) for the fill and `--text-2` (`#9B9DA9`) for the label. `LoginOverlay` adds one style rule and the attribute `data-login-open` on `<html>`. The rule skips controls inside `.fusion-layer`.
- The login overlay does not show the `?error=` query as a message. The text could come from an attacker.

### Overlay surfaces

- The dialog and sheet use `--panel` (`#101117`). Saved account rows, the session ended account summary and the Welcome groups have transparent backgrounds. A saved account row uses `--chip` on hover.
- A saved account tile and the session ended account summary have no background, so they have no padding. Their avatar and button sit on the content edge of the sheet or dialog (16 px on mobile, 24 px on desktop). The gap between blocks is 16 px.
- A saved account row reaches 12 px past the content edge on each side, so its hover fill has room. The avatar sits on the content edge. The remove icon is in line with the close icon of the header.
- The saved account monogram, sign-in method mark and verification code boxes use `--chip`. The active code box has an amber border. A wrong code gives all 6 boxes red borders.

## Open items

- Two boards show the state "session ended" in two layouts. N-Account-Login-Expired shows the Return layout with all saved accounts. N-Global-LoggedOut shows one account card. The shell sends `reason: "expired"`, and the code shows the one account card. `openLogin({ expired: true })` with no reason shows the Return layout. The owner must confirm one layout.
- After "Resend code" the six boxes are empty. The boards keep the old digits (4 8 2 9 1 3) under "New code sent.". The code clears on purpose. The old digits belong to a code that no longer works. A full row would need six deletes before a new try. The owner can ask for the board look.
- The resend timer counts down from 60 s. The boards show the fixed text "Resend in 0:42" and "Resend in 0:59".
- Some states have no board and no copy. The code uses "Could not log in. Try again." (a login that broke), "Could not send the code. Try again." and "Passkey not added. Try again." (Welcome, copied from the Settings board). It also uses "Too many codes were requested. Wait a minute and try again." The line shows under the email field. It also shows on the code view when "Resend code" fails.
- `/auth/return` shows, when the user starts no sign-in, "Sign-in did not finish", "Something went wrong. Log in again." and a "Log in" button that opens Markets with the login overlay. The owner must confirm the copy.
- The grey rule for page primaries lives in `LoginOverlay`. The foundation can move it to `fusion.css` under `html[data-login-open]`.
- Three fixes came from other units. The Trade account area now shows "Log in to see balances and orders" without a session. The shared `Sheet` now takes `onOpenAutoFocus`, so `frame.tsx` can replace `SheetFocus` with it. The shared `Dialog` and `Sheet` show a description only when the caller gives one. `OverlayFrame` still passes a screen reader line of its own (`SR_HINTS` in `frame.tsx`).
- `TermsLine` shows each link only when its variable is set. It joins two links with "and". It hides the whole line when neither variable is set. The legal pages do not exist yet, so the line stays hidden today.
- The boards use a fingerprint mark for a passkey on a saved row and a key mark on the session ended card and on "Add a passkey". The code follows the boards.
- Welcome hides "Add a passkey" when the browser has no passkey support. No board shows that state.
- The toast "Wallet ready" follows the boards. `onContinue` passes `layout: "stacked"`, `mobileActions: "aside"` and `countdown: false`. Desktop stacks the line and "Deposit" on two rows with an X and no bar. Mobile puts "Deposit" and the X in one row.
- Welcome shows a skeleton line under the title and a skeleton for the address until the session and wallet reads finish. The dialog keeps its size. With no wallet, the address shows "-".
- With the scenario `welcome`, the mock portfolio still shows $397.53 in the account pill. The board shows $0.00. Add the portfolio scenario `empty` to the scenario to see the board value.
- A real Safari redirect to `/auth/return` needs a real Turnkey organization. It was not tested here.
- The resend button shows at once after a wrong or expired code, as the boards show. The server can answer with "rate limited".

## New terms
- **session ended dialog**: the "Welcome back" overlay with the line "Your session ended." and one account card.
