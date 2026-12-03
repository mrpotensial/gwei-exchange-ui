# 05. Turnkey and signing

This part of the app talks to Turnkey and signs every transaction. It has three services (`auth`, `passkey`, `wallet`), the chain helpers, and the live write plans for swap, lend, faucet and Withdraw.
It owns no route. The login, Settings, Portfolio, Trade, Lend and Faucet screens call it through hooks. This document is for the main developer who connects it to a real Turnkey organization.
Linear ticket: STE-80. The method catalogue is in `design-v2/build/ctx/SERVICE-CATALOGUE.md`. The research is in `design-v2/build/ctx/TURNKEY.md` and `design-v2/build/ctx/CHAIN-AND-WS.md`.

## Routes

None. These routes use the code.

| Route | Uses | Hooks |
|---|---|---|
| Login overlay (any route) | `auth`, `passkey` | `useAuthActions`, `useSavedAccounts`, `useSession`, `useAddPasskey` |
| `/auth/return` | `auth.completeRedirect()` | `useAuthActions().completeRedirect` |
| `/settings` | `auth`, `passkey`, `wallet` | `useProfile`, `useLinkedMethods`, `usePasskeys`, `useWallets`, `useExportSecret` |
| `/portfolio` | `portfolio.planWithdraw()`, `wallet` | `useWithdraw`, `useWallets` |
| `/trade/[base]`, Markets quick buy | `swap.plan()` | `useSwapRun` |
| `/lend/[market]` | `lend.plan*()` | `useLendAction` |
| `/faucet` | `faucet.planClaim()` | `useClaim` |

## Components

| Part | File | What it does |
|---|---|---|
| Auth adapter (live) | `src/fusion/data/live/auth.ts` | Logs in with Google, Apple, an email code or a passkey. Keeps saved accounts, the session state and the linked methods. |
| Passkey adapter (live) | `src/fusion/data/live/passkey.ts` | Lists, adds and removes passkeys. |
| Wallet adapter (live) | `src/fusion/data/live/wallet.ts` | Lists wallets, makes a sub wallet, renames, sets the active wallet, exports and imports. |
| Mock adapters | `src/fusion/data/mock/{auth,passkey,wallet}.ts` | Reproduce every login and wallet state of the boards. |
| Fixtures and mock state | `src/fusion/data/fixtures/{auth,passkey,wallet}.ts` | Hold the board people, passkeys, wallets and the scenario flags. |
| Hooks | `src/fusion/data/hooks/{auth,passkey,wallet}.ts` | Wrap the three services in TanStack Query hooks. |
| Turnkey helpers | `src/fusion/data/chain/turnkey.ts` | Waits for provider state, maps errors, holds the device stores. Used by the three live adapters only. |
| Chain helpers | `src/fusion/data/chain/*.ts` | Hold the ABIs, amounts, token metadata, allowance and approve, wrap and unwrap, fee estimate and `signAndSend`. |
| Swap writes | `src/fusion/data/live/swap.writes.ts` | Builds the `swap.plan()` steps. |
| Lend writes | `src/fusion/data/live/lend.writes.ts` | Builds the supply, withdraw, borrow, repay and collateral plans. |
| Faucet writes | `src/fusion/data/live/faucet.writes.ts` | Builds the claim plan and keeps the client cooldown. |
| Portfolio writes | `src/fusion/data/live/portfolio.writes.ts` | Builds the Withdraw plan (native MON, and an ERC-20 transfer). |

## Data

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Session state | `auth.getSession()` | live | `ctx.identity`, which `ServicesProvider` derives from Turnkey and the session marker |
| Log in with Google or Apple | `auth.loginWithOAuth()` | live | `handleGoogleOauth` or `handleAppleOauth` (popup), then `completeOauth` |
| Send an email code | `auth.requestEmailCode()` | live | `initOtp` |
| Check the code, log in or sign up | `auth.verifyEmailCode()` | live | `createApiKeyPair`, `verifyOtp`, then `loginWithOtp` or `signUpWithOtp` |
| Log in with a passkey | `auth.loginWithPasskey()` | live | `loginWithPasskey` |
| Log in as a saved account | `auth.loginAsSaved()` | live | The method of the saved account |
| End of an OAuth redirect | `auth.completeRedirect()` | live | The kit runs `completeRedirectOauth` when the page loads |
| Log out | `auth.logout()` | live | `logout` and the session marker |
| Profile and name | `auth.getProfile()`, `auth.updateDisplayName()` | live | `user`, `updateUserName` |
| Linked accounts | `auth.getLinkedMethods()`, `linkProvider()`, `linkEmail()`, `unlinkMethod()` | live | `user.oauthProviders`, `addOauthProvider`, `updateUserEmail`, `removeOauthProviders`, `removeUserEmail` |
| Saved accounts | `auth.listSavedAccounts()` and two more | live | localStorage `gwei_exchange_saved_accounts` |
| Passkeys | `passkey.list()`, `add()`, `remove()` | live | `httpClient.getAuthenticators`, `addPasskey`, `removePasskeys` |
| Wallets | `wallet.list()`, `getActive()`, `setActive()` | live | `useTurnkey().wallets`, `classifyWallets`, device stores |
| New wallet | `wallet.create()` | live | `createWalletAccounts` on the Main wallet |
| Rename | `wallet.rename()` | live (device store) | localStorage `fusion:wallet-names`. Endpoint needed for names across devices. |
| Export | `wallet.exportSecret()` | live | `IframeStamper` at `export.turnkey.com`, `exportWallet`, `exportWalletAccount` |
| Import | `wallet.prepareImport()` | live | `IframeStamper` at `import.turnkey.com`, `initImportWallet`, `importWallet` |
| Swap, wrap, unwrap | `swap.plan()` | live | `DexAggregator.swapWithBestRoute`, `WMON.deposit`, `WMON.withdraw` |
| Supply, withdraw, borrow, repay, collateral | `lend.planSupply()` and four more | live | Pool functions on chain 143 |
| Claim test tokens | `faucet.planClaim()` | live | `mint` on the test token, chain 143 |
| Withdraw | `portfolio.planWithdraw()` | live | A transfer from the active wallet |

## Feature map

Client only means the feature works with the Turnkey auth proxy and no Gwei server.

| Feature | SDK call | File | Client only | Needs |
|---|---|---|---|---|
| Google and Apple login | `handleGoogleOauth`, `handleAppleOauth`, `completeOauth` | `live/auth.ts` | Yes | Auth proxy, OAuth client IDs, allowed origins |
| Email code login | `initOtp`, `verifyOtp`, `loginWithOtp`, `signUpWithOtp` | `live/auth.ts` | Yes | Email OTP of 6 numeric digits |
| Passkey login | `loginWithPasskey` | `live/auth.ts` | Yes | Passkeys enabled, `passkeyConfig.rpId` in production |
| Session expiry | The session marker in `ServicesProvider` | `live/auth.ts` | Yes | Nothing |
| Saved accounts | localStorage | `chain/turnkey.ts` | Yes | Nothing |
| Linked accounts | `addOauthProvider`, `removeOauthProviders`, `updateUserEmail` | `live/auth.ts` | Yes | The rule for joined accounts in the dashboard |
| Passkey list, add, remove | `getAuthenticators`, `addPasskey`, `removePasskeys` | `live/passkey.ts` | Yes | Nothing |
| Wallets, new wallet, active wallet | `wallets`, `createWalletAccounts` | `live/wallet.ts` | Yes | Nothing |
| Wallet names on one device | localStorage | `chain/turnkey.ts` | Yes | Nothing |
| Wallet names on all devices | None | `live/wallet.ts` | No | `PUT /api/user/wallets/{address}/name` and a verified session |
| Export and import | `IframeStamper`, `exportWallet`, `importWallet` | `live/wallet.ts` | Yes | Nothing |
| Every transaction | `ctx.signTransaction`, `eth_sendRawTransaction` | `chain/tx.ts` | Yes | An RPC route (`/api/rpc` exists) |
| Watchlist and alerts by account | None | Not in this unit | No | A verified session on the server |

## Dashboard settings

The owner sets these in the Turnkey dashboard. The code cannot read them. Use a separate organization and auth proxy config for development.

1. Open "Embedded Wallets", then "Configuration". Turn the auth proxy on. Copy the config ID to `NEXT_PUBLIC_AUTH_PROXY_ID`.
2. Add the allowed origins. Use exact URLs and no wildcards: `https://gwei.exchange`, `https://www.gwei.exchange`, `https://app.gwei.exchange`, `https://gwei-exchange.vercel.app`.
3. Add `http://localhost:3000` to the development organization only. A Vercel preview URL changes on every deploy, so a preview cannot log in.
4. Turn on Email OTP, Passkeys, Google and Apple. Turn off SMS, external wallets and X.
5. Set the Email OTP length to 6 and the type to numeric. The login boards have 6 boxes and a numeric keypad. Set the app name and logo of the email.
6. Set the session length. The default is 15 minutes. A tab that stays open refreshes the session. A closed tab ends it. The owner must choose a length (see Open items).
7. Set the rule for joined accounts. Turnkey joins Google to an email account with the same verified address. It does not join Apple.
8. Google: set the client ID in `NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID`. Register the redirect URI in Google Cloud. It must equal `oauthRedirectUri`, with no slash at the end.
9. Apple: create a Services ID and set it in `NEXT_PUBLIC_APPLE_OAUTH_CLIENT_ID`. Register an HTTPS return URL. Apple does not accept `localhost`, so Apple login cannot run locally.
10. In `src/config/turnkey.ts`, add `passkeyConfig.rpId`. Set it to the registrable domain for production only, for example `gwei.exchange`. The file has no `passkeyConfig` today. A passkey made on one host name does not work on another.
11. In the same file, set `oauthRedirectUri` to `<app url>/auth/return`. It points at the site root today. Add `auth.methods` and set it explicitly. Add `walletConfig.features.auth` and `walletConfig.features.connecting` and set both to `false`.
12. In `src/app/root-providers.tsx`, add `onAuthenticationSuccess: ({ action, method }) => recordAuthenticationResult({ action, method })` to the `TurnkeyProvider` callbacks. The OAuth redirect return then knows a new user for sure. `src/providers/index.tsx` already holds this callback, but no layout mounts that file.

## Environment variables

| Variable | Used for |
|---|---|
| `NEXT_PUBLIC_ORGANIZATION_ID` | The parent organization. Every user gets a sub-organization under it. |
| `NEXT_PUBLIC_AUTH_PROXY_ID`, `NEXT_PUBLIC_AUTH_PROXY_URL` | The Turnkey auth proxy. |
| `NEXT_PUBLIC_BASE_URL` | The Turnkey API URL. Default `https://api.turnkey.com`. |
| `NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID`, `NEXT_PUBLIC_APPLE_OAUTH_CLIENT_ID` | OAuth client IDs. |
| `NEXT_PUBLIC_APP_URL` | The base of `oauthRedirectUri` in production. |
| `NEXT_PUBLIC_FUSION_DATA` | Mode of each service, for example `auth=mock`. See 03-data-layer.md. |
| `NEXT_PUBLIC_NETWORK` | The default network. Default `mainnet`. |

The web app has no secret for Turnkey. Do not add `TURNKEY_API_PRIVATE_KEY`, `TURNKEY_API_PUBLIC_KEY` or any warchest key. See "Rules".
The local `.env.local` has dummy Turnkey values, so the Turnkey client never gets ready. Every login method then rejects with `unavailable`. Test the live path in a real sandbox organization, or use mode `mock`.

## Login, session and Welcome back

`ServicesProvider` derives the identity from Turnkey. A stored session marker with no Turnkey session means "expired". The marker makes the app show "Welcome back" with "Your session ended.".
The Turnkey callback `onSessionExpired` fires only from a live timer in an open tab. Turnkey clears a session that ends while no tab is open, and sends no callback. The marker covers both cases.

- `ServicesProvider` writes the marker when a login completes. `auth.logout()` clears it, so an explicit log out never shows "Your session ended.".
- Call `auth.logout()` when the user closes "Welcome back" without a login. It clears the marker, so the next load does not show it again.
- `auth.onSessionExpired(listener)` fires when a live session changes from "loggedIn" to "expired".

An email login uses two steps. `verifyOtp` binds the verification token to a key pair. `loginWithOtp` or `signUpWithOtp` must use the same key pair. The adapter keeps the token for 1 hour in memory.
If sign-up fails, `verifyEmailCode` rejects with `setup_failed`. "Try again" calls it again with the same code. The adapter skips `verifyOtp` and needs no new code.

A new user gets one wallet named "Main wallet" with one Ethereum account at `m/44'/60'/0'/0/0`. The user name comes from the OAuth name or the start of the email. A new user never starts with a passkey. Welcome offers "Add a passkey".

## Signing

Every write is a `TxPlan`. The runner in `src/fusion/data/steps.ts` runs it. Each transaction takes the same path.

1. `ctx.signTransaction` signs the unsigned EIP-1559 transaction with `useTurnkey().signTransaction` for the wallet account of the plan. `chainStep()` pins that wallet when it creates the step. If another wallet is active when the step runs, the step fails with `unauthenticated`. The session key signs. No prompt shows.
2. The code computes the hash from the signed bytes, then `eth_sendRawTransaction` sends it through `/api/rpc`. If the answer is unclear, the code looks for the hash on the node and ends as `pending` with that hash. It never ends as a retry that signs a new nonce.
3. The runner reads the receipt and checks `receipt.status`. A reverted receipt fails the step and returns the fee that the transaction spent.
4. After 60 seconds without a receipt, the state shows "Still confirming". After 5 minutes the outcome is `pending`. The runner can resume the step with the same hash and send no second transaction.

`chain/tx.ts` exports `signAndSend(ctx, request, io, { network })`. It runs the path above on any network. `chainStep()` turns one transaction into a plan step.
Lend and faucet pass `network: "mainnet"`. The test tokens, the pool and the aggregator exist on chain 143 only. Swap runs on the network of the chip, and Testnet rejects with `unsupported_network`.

Withdraw signs through the same path. It never uses `@turnkey/viem` `createAccount` with the parent organization id (`src/lib/web3.ts:123`). Turnkey would reject that request.

### Plans

| Plan | Steps (ids) | Notes |
|---|---|---|
| Swap | `wrap?`, `approve?`, `swap`, `unwrap?` | `wrap` when the pay token is MON. `unwrap` when the receive token is MON and `NATIVE_OUT` is "unwrap". Today `NATIVE_OUT` is "wmon", so the swap delivers WMON. The service decides the steps when it builds the plan. |
| Wrap or unwrap alone | `wrap` or `unwrap` | One transaction. No quote. |
| Supply | `approve?`, `supply` | Blocked with `lend_blocked` when the wallet borrows the token. |
| Withdraw (lend) | `withdraw` | "Max" with debt sends an exact safe amount, never `maxUint256`. When the pool cash is below the supplied amount, "Max" sends the exact cash. With 0 cash the plan stops as `lend_blocked`. |
| Borrow | `borrow` | Variable rate. Blocked when the wallet supplies the token or has no collateral. |
| Repay | `approve?`, `repay` | "Max" sends `maxUint256` only when the wallet holds the debt plus 0.1%. |
| Collateral | `collateral` | `setUserUseReserveAsCollateral`. Blocked while the wallet has debt. |
| Claim | `mint` | One claim for each token every 60 seconds on one device. |
| Withdraw (wallet) | `transfer` | Native MON, or an ERC-20 when the params hold `token`. |

The swap step sets `amountOutMin` from `quote.minAmountOut`, so the slippage of the user applies. It decodes the `SwapExecuted` event for the real `amountOut`. The unwrap step unwraps that amount.
`APPROVAL_MODE` in `src/fusion/lib/constants.ts` decides the approval. Today it is "exact". "exact" approves the amount of the trade. "standing" approves `maxUint256` once. Both skip the step when the allowance is enough.
The plan simulates a withdraw or a borrow before the wallet signs. It refuses a call that the pool would reject. Aave code 35 or 36 becomes `health_factor`.

## Wallet model

An account has many wallets. A sub wallet is the next account of the Main Turnkey wallet, so one seed phrase restores Main and every sub wallet. An imported wallet is its own Turnkey wallet.
`classifyWallets` turns `useTurnkey().wallets` into Main, sub and imported wallets. It ignores the Turnkey wallet name. Every old wallet has the name "Gwei Exchange Wallet".

- "New wallet" calls `createWalletAccounts` on the Main wallet. The next path index is the highest index plus one, not the number of accounts. The new wallet becomes active.
- Names live in localStorage `fusion:wallet-names`. A name has 1 to 24 characters and is unique in the account. The Main wallet has no rename.
- The active wallet is in `fusion:active-wallet`, and in `fusion:active-wallet-by-account` for each account. A second account on the same device restores its own wallet.
- A switch of the active wallet needs no new session and no prompt. The session key signs for every account of the sub-organization. While a plan builds or runs, a wallet switch, "New wallet" and a network switch get refused (`state/plans.ts`).
- The provider and `wallet.getActive()` read the active wallet with the same function, `readActiveAddress(main)`.
- Export shows the secret only inside the Turnkey frame. The code never reads it. A private key export uses the address (`exportWalletAccount`). The old code passed an address as `privateKeyId`, which is wrong.
- Import accepts a seed phrase and adds an Ethereum account only. A private key import is not built (see Open items).

## States

Set a scenario in development with `localStorage["fusion:scenario"]`, and the mode with `localStorage["fusion:data"]`. Example: `{"auth":"mock"}` and `{"auth":"loggedOut"}`.
Names match with any case and any dash, so `wrongCode`, `wrong-code` and `wrong_code` are the same. The default scenario of `auth` is `loggedIn`.

| Service | Scenario | What it does | Board |
|---|---|---|---|
| `auth` | `loggedIn` (default) | The user "zee" with the board wallets, 2 saved accounts and 3 passkeys. | Every board with a user |
| `auth` | `loggedOut`, `returning` | Logged out. 2 saved accounts: "zee" (passkey) and "monad.trader" (Google). Any login works. | G-Login `saved: true` |
| `auth` | `newDevice` | Logged out. No saved account. | G-Login `saved: false` |
| `auth` | `manySaved` | 3 saved accounts. | G-Login `other: true` |
| `auth` | `expired` | The status is "expired". "Welcome back" shows "Your session ended.". | N-Account-Login-Expired |
| `auth` | `newUser` | Every login is a sign-up. The wallet list has one wallet. | N-Account-Login-Setup, N-Account-Welcome |
| `auth` | `emailCode` | Logged out. Any 6 digit code works. | N-Account-Login-Email |
| `auth` | `wrongCode`, `expiredCode` | The code check rejects with `invalid_code` or `expired_code`. | N-Account-Login-WrongCode |
| `auth` | `setupFail` | With `newUser`: the setup rejects with `setup_failed`. | G-Login `step: setupFail` |
| `auth` | `blocked`, `popupClosed` | `loginWithOAuth` rejects with `popup_blocked` or `popup_closed`. | N-Account-Login-Blocked |
| `auth` | `oauthPending` | `loginWithOAuth` never resolves. | N-Account-Login-Google |
| `auth` | `passkeyCancelled` | `loginWithPasskey` rejects with `passkey_cancelled`. | G-Login `auth: cancelled` |
| `auth` | `offline` | Every login method rejects with `offline`. | N-Account-Login-Offline |
| `auth` | `rateLimited` | `requestEmailCode` rejects with `rate_limited`. | None |
| `auth` | `returnSigning`, `returnNew`, `returnError` | The OAuth return screen: wait, new user, error. | N-Account-OAuth-Return |
| `auth` | `noEmail`, `onlyMethod`, `linkError` | The Settings states for a private relay email, one method and a linked Apple account. | G-Settings |
| `passkey` | `default` | 3 passkeys: "MacBook Pro Touch ID", "iPhone Face ID" and "YubiKey 5C". | G-Settings |
| `passkey` | `one`, `none` | 1 passkey (remove rejects with `last_passkey`), or none. | G-Settings |
| `passkey` | `addingWaiting`, `addingCancelled` | `add` never resolves, or rejects with `passkey_cancelled`. | G-Settings `adding` |
| `passkey` | `removing`, `unsupported` | `remove` takes 2 seconds. Or the browser has no WebAuthn. | N-Account-Passkey-Remove |
| `wallet` | `default` | "Main wallet" (0x8f3a…41c2) and "Wallet 2" (0x5d0c…a7e3). Main is active. | G-Settings, N-Global-AccountMenu |
| `wallet` | `one`, `three`, `imported` | One wallet. Or 3 wallets with "Wallet 3" (0x2b91…e07d). Or the default plus "Imported wallet" (0x51ac…9e07). | G-Settings, `menu: created` |
| `wallet` | `wallet2Active`, `renamed` | "Wallet 2" is active. Or "Wallet 2" shows as "Trading". | G-Settings `activeWallet`, `renamed` |
| `wallet` | `switching`, `creating` | `setActive` takes 1.2 seconds. `create` takes 1.5 seconds. | N-Global-AccountMenu |
| `wallet` | `importInvalid` | The import rejects with `invalid_secret`. | N-Account-Import |

Every service also has `loading` and `error`. The transaction scenarios of the plan runner work on every mock plan. See 03-data-layer.md.
The catalogue lists 2 passkeys, and 3 wallets for `default`. The boards show 3 passkeys and 2 wallets, so the boards win.
`expireMockSession()` in `src/fusion/data/mock/auth.ts` ends the mock session at run time. Use it to see "Welcome back" without a reload.

## Backend integration

1. Create a sandbox Turnkey organization and an auth proxy config. Complete "Dashboard settings". Put the values in `.env.local`.
2. Set `NEXT_PUBLIC_FUSION_DATA` to `auth=live,passkey=live,wallet=live`. These are the defaults, so no change is usual.
3. In `src/config/turnkey.ts`, follow steps 10 and 11 of "Dashboard settings". In `src/app/root-providers.tsx`, follow step 12.
4. Run each login method once: Google, an email code for a new and an old address, a passkey. Check the error for a cancelled passkey prompt. `mapTurnkeyError` in `chain/turnkey.ts` holds the error codes. No live call ran in this build, so add the real codes.
5. Wallet names stay on the device until the backend builds `PUT /api/user/wallets/{address}/name` (see 04-endpoints.md). Then change `wallet.rename` in `live/wallet.ts` to call it.
6. Build the session check for the server: `GET /api/session`. Verify the Turnkey session JWT with `verifySessionJwtSignature` from `@turnkey/crypto`. Map `organization_id` to the account. See 04-endpoints.md.
7. Send `Authorization: Bearer <session.token>` from the client to every route that needs a user. Key the watchlist, alerts and wallet names by the Main wallet address, not by the active wallet.
8. Check the owner answers in `src/fusion/lib/constants.ts`: `APPROVAL_MODE` is `exact`, `NATIVE_OUT` is `wmon` and `NETWORK_FEATURES.testnet` turns swap, lend and faucet off. Both behaviours of the first two exist.
9. Send a real transaction from each plan once, alone. Check the order of the steps and the receipt status. Send the first real write of a plan alone.

## Rules

These rules come from `docs/security/2026-10-07-turnkey-server-actions.md` and the product rules.

- No server action and no route signs with the parent organization API key. A server action is a public endpoint.
- A future server route must verify the session of the caller and that the caller owns the sub-organization it touches.
- Never call a Turnkey API that needs the parent API key. Every call here uses the auth proxy or the session of the user.
- Never use `@turnkey/sdk-react` or `src/providers/auth-provider.tsx`. Its provider is not mounted. Never use `handleLogin`: its CSS cannot load in this app.
- Export stamps the request with a passkey when the user has one. The constant `EXPORT_STAMP_WITH_PASSKEY` in `live/wallet.ts` controls it. This is a client choice only. A script on the app origin can call `exportWallet` with the session stamp, and Turnkey accepts it. The real control is a Turnkey policy that allows `ACTIVITY_TYPE_EXPORT_WALLET` only with a WebAuthn stamp. Add that policy to the sub-organization before launch. A user with no passkey exports with the session key in any case.
- Any script that runs on the app origin can sign for all wallets during a session. The content security policy in `next.config.js` does not stop that today. Its `script-src` allows `'unsafe-inline'` and `'unsafe-eval'`, because TradingView and Next need them. The `img-src` also allows `http:`.
- To remove `'unsafe-inline'` from `script-src`, set a nonce for each request in Next middleware and add `'strict-dynamic'`. To remove `'unsafe-eval'`, find which TradingView code needs it and load the chart in its own frame. Then drop the Facebook script host if Facebook login stays off, and drop `http:` from `img-src`.
- The secret of an export and an import shows only inside the Turnkey frame. Never log it. Never put it in React state.
- Every transaction checks `receipt.status`. A reverted transaction is never a success.
- The Withdraw recipient is never prefilled. The old dialog sent funds to a Turnkey address when the field stayed empty.
- Lend and faucet always send on chain 143. Swap rejects on Testnet.
- Live mode never shows invented data. When a source is absent, a service returns an empty or unavailable result.

## Open items

- Session length: the owner must choose. A short session makes "Welcome back" show often.
- Sub wallet model: the code uses accounts of the Main wallet (decided). Names stay on the device until the backend exists.
- Private key import: not built. Turnkey needs the type before the frame loads, and the board has one frame. The SDK does not list an imported key as a wallet.
- Link an account on Safari and phones: `linkProvider` uses `handleAddOauthProvider`. That kit helper can show its own page. The popup path is headless.
- The login result has no field for "another account signed in". Add `accountMismatch` to `LoginResult` if the screen must warn when a saved account logs in as a different account.
- Facebook and Discord users: their sub-organizations may have no other method. Keep the provider flags on in the dashboard until each user adds another method.
- Apple login creates a second account when the same person also uses email. Turnkey links Google only.
- Gas: the plans use the estimate of the node. Monad bills the gas limit. A buffer is not added.
- `getUserConfiguration` and `setUserUseReserveAsCollateral` live in `chain/abis.ts`, not in `POOL_ABI`. Move them when `src/config/lending.ts` changes.
- The Withdraw contract has no `token` field. The ERC-20 transfer works through `WithdrawPlanParams`.
- The content security policy allows `'unsafe-inline'` and `'unsafe-eval'` for scripts. See "Rules" for the way to remove them. Review ID SEC-F4 in 91-review.md.
- "Export needs a passkey" is a client choice only. Add a Turnkey policy that requires a WebAuthn stamp for export. Review ID SEC-F7 in 91-review.md.
- No mounted provider calls `recordAuthenticationResult`. The redirect return guesses a new user from the age of the account. The only caller is in `src/providers/index.tsx`, which no layout mounts.

## New terms

- **session marker**: the localStorage record that a session existed. It makes "Welcome back" show after a session ended.
- **saved account**: an account that this device remembers for "Log in as". It is not a session.
- **secure frame**: the Turnkey iframe that shows a secret or reads one.
