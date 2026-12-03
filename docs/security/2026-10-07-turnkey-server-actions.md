# Turnkey server actions were callable by anyone (fixed 2026-10-07)

## Why

`src/actions/turnkey.ts` was a `"use server"` module. Next.js turns every server action that client code
imports into a public POST endpoint. Anyone can call it from a script without logging in. Next's built-in
Origin check only stops cross-site browser requests, not direct calls.

The module signed every request with the parent organization's Turnkey API key
(`TURNKEY_API_PUBLIC_KEY` / `TURNKEY_API_PRIVATE_KEY`). It never checked who was calling or whether the
caller owned the account it touched. Anyone could:

| Action | What a stranger could do |
|---|---|
| `createUserSubOrg` | Create sub-organizations, each with a wallet, in our Turnkey organization (cost, quota, spam). |
| `initEmailAuth` | Make Turnkey send sign-in emails to any address (and create a sub-org for it). |
| `getSubOrgId`, `getSubOrgIdByEmail`, `getSubOrgIdByUsername`, `getSubOrgIdByPublicKey` | Check whether an email, username or key has a Gwei account (user enumeration). |
| `getUser`, `getWallet`, `getWalletsWithAccounts` | Read any user's profile and wallet addresses by sub-org id. |
| `getAuthenticators`, `getAuthenticator` | Read any user's passkey list by sub-org id and user id. |
| `oauth` | Run an OAuth login against any sub-org with the parent key (Turnkey still checks the OIDC token). |
| `fundWallet` | Make the warchest wallet (`TURNKEY_WARCHEST_*`) send 0.01 to any address that has never received a transaction. Fresh addresses are free, so it could be drained 0.01 at a time. |

Separately, `/api/turnkey-sign` was never called by the app. Its only protection in `src/proxy.ts` was
"some Authorization header or `__session` cookie is present".

The login code that used these actions was already broken. It reads `useTurnkey` from
`@turnkey/sdk-react`, whose provider is never mounted; the app mounts `@turnkey/react-wallet-kit`. So the
email, passkey and username sign-in never completed. Only the OAuth buttons, which go through
react-wallet-kit and the Turnkey auth proxy, work, and they never touched these actions.
The full map is in the login review (design-v2/login-review/01-code.md, kept outside git).

## How it was fixed

Removed rather than guarded, because nothing that works needed them:

- **Deleted** `src/actions/turnkey.ts`, so no server code holds the parent-org or warchest key any more.
  Also deleted `src/actions/index.ts` (re-exported it, unused).
- **Deleted** `fundWallet` and its client wrapper in `src/lib/web3.ts`, plus
  `src/app/(dashboard)/portfolio/components/WalletCard.tsx`, the only caller, which nothing rendered.
- **Settings passkey list** (`src/components/Passkeys.tsx`) now reads `getAuthenticators` /
  `getAuthenticator` through `httpClient` from react-wallet-kit. That signs with the user's own session,
  so Turnkey only returns the caller's own passkeys. Removing a passkey already worked this way.
- **`src/providers/auth-provider.tsx`**:
  - Removed every server-action call.
  - `initEmailLogin` now reports "Email sign-in is not available. Continue with Google or Apple." instead
    of creating sub-orgs.
  - `loginWithUsername` and `loginWithPasskey` no longer look accounts up on the server.
  - Deleted the unused `registerWithUsername`, `loginWithOAuth`, `loginWithGoogle`, `loginWithApple` and
    `loginWithFacebook`.
  - Those paths failed before and still fail. Passkey and username sign-in now fail with "Passkey sign-in
    is not available. Continue with Google or Apple." instead of a server lookup (an unknown email used
    to get "User not found"). Google, Apple, Facebook and Discord sign-in are untouched.
- **`src/env.mjs` and `.env.example`** no longer declare `TURNKEY_API_*`, `TURNKEY_WARCHEST_*` or
  `WARCHEST_PRIVATE_KEY_ID`.
- **Deleted** `/api/turnkey-sign` and its guard and matcher in `src/proxy.ts`.

Checked: `tsc --noEmit` passes, and an independent review traced every import of the removed code
(no callers left). `/market`, `/settings`, `/portfolio` and `/email-auth` compile and return
200 on the dev server. ESLint could not run: the repo's `.eslintrc.json` crashes ESLint 8.57 ("Converting
circular structure to JSON") with or without this change.

## To do when this ships

1. Remove `TURNKEY_API_PRIVATE_KEY`, `TURNKEY_API_PUBLIC_KEY` and the four `TURNKEY_WARCHEST_*` /
   `WARCHEST_PRIVATE_KEY_ID` values from the web app's deployment environment. The web app no longer uses
   them, so the key never needs to be there. Rotate the parent API key in the Turnkey dashboard if there
   is any doubt about past exposure.
2. In the Turnkey dashboard, look for:
   - sub-organizations created outside normal sign-ups;
   - sign-in emails sent in bulk;
   - outgoing warchest transfers of 0.01 to unknown addresses.
3. Login v2 (design brief: design-v2/brief/BRIEF-LOGIN-V2.md, outside git) rebuilds email and passkey sign-in on react-wallet-kit
   (email OTP and passkeys through the Turnkey auth proxy). No server code should ever sign with the
   parent key on behalf of an unauthenticated caller. Any future server action must verify the caller's
   session and that they own the sub-org they touch.

## Not changed (noted for follow-up)

- `src/actions/web3.ts` and `src/actions/blockchain.ts` are also `"use server"`. They only read public
  chain data, but anyone can use them as a free RPC / data proxy. Only `getTokenPrice` is used.
- Route handlers under `src/app/api/` were not reviewed in this fix.
