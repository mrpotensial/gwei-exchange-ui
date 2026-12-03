# 90. Open items

This file lists every open item and every owner question from the frontend docs. Each row names the doc it comes from. Fix an item in its own doc first, then update this file.
Linear ticket: STE-80. The review of 2026-10-08 is in 91-review.md. The owner questions that the build collected are in `design-v2/build/OWNER-QUESTIONS.md`. `design-v2` is git-excluded, so that file exists on the build machine only.

## How to read this file

The column "Type" has one of five values.

| Type | Meaning |
|---|---|
| Owner | The owner must pick an answer. The code keeps a default until then. |
| Backend | The backend must build or change something. The frontend needs no code change after it. |
| Frontend | The frontend has a task to do. The doc names the file. |
| Board | Two boards disagree, or a state has no board. The code follows one rule. |
| Check | Nobody has tested it yet on a device or on a real Turnkey organization. |

The column "Doc" names the file in `docs/frontend` that holds the full text. Open that doc for the context, the file names and the board names.

## Owner questions from the build

These seven questions come from `design-v2/build/OWNER-QUESTIONS.md`. The rows in the area tables repeat them with the doc that holds the detail.

| No. | Question | Code today | Doc |
|---|---|---|---|
| 1 | Title of the toast after a cancel that follows a part fill: "Order cancelled, 40% filled", "Order cancelled" or "Order cancelled · 40% filled". | The first one | 13-limit.md |
| 2 | Session ended: the Return layout with all saved accounts, or the card with one account. | `SystemEffects` opens the card. `expired: true` alone gives the Return layout. | 19-login.md |
| 3 | Copy for four errors that have no board. They cover a wallet switch, wallet creation, log out and a network switch. | The shell gives each error a title. | 01-architecture.md |
| 4 | Top bar between 1024 and 1429 px: the search field is narrow and off centre, and it is an icon button below 1280 px. | The code does it. No board shows it. | 01-architecture.md |
| 5 | A swap to MON delivers WMON, because `NATIVE_OUT` is "wmon". The owner answered "nothing yet". | The ticket and the toasts name WMON. | 12-ticket.md |
| 6 | Market order toast: "Buy complete" and "Bought 2,903.70 WMON" on the boards, or "Swap complete" and "Received X for Y" in the build. | One pattern for both layouts | 12-ticket.md |
| 7 | T-Buy-1-Ready shows a fee of 0.0021 MON for "Approve and buy", which is two transactions. | The code shows 0.0042 MON, the true sum. | 12-ticket.md |

## Shell and layout

| Item | Type | Doc |
|---|---|---|
| The top bar centre column is not on the page centre between 1024 and 1429 px. The boards define 1440 px only. The icon button below 1280 px needs the owner to confirm it. | Owner | 01-architecture.md |
| Telegram and Docs have no URL yet. Their status bar icons are not links until the owner gives the addresses (21-global.md, "Change the status bar links"). | Owner | 01-architecture.md |
| The `/spot` and `/swap` redirects leave the old query values in the URL. The Trade section must ignore them. | Frontend | 01-architecture.md |
| Four errors have no board. They cover wallet creation, a wallet switch, log out and a network switch. Wallet and network errors can use "Nothing changed. Try again." Log out can use "Try again." | Owner | 01-architecture.md |
| `src/config/site.ts` still holds the Turnkey template repo URL in `links.github`, because `SiteConfig` in `src/types/index.d.ts` requires the field. Nothing reads it. Make the field optional and delete the URL. | Frontend | 01-architecture.md |
| The Next.js indicator and the React Query button cover the lower corners in screenshots. Hide them with a flag for development only. | Frontend | 01-architecture.md, 06-run-and-test.md |
| The `/v1` layout calls `notFound()` in production. Development still mounts the v1 shell. Delete the legacy folders and packages when the owner approves. | Owner | 01-architecture.md |
| The status bar always shows the preset chip and hides each link icon until its variable is set. The boards disagree on the icons (two, three or four). The owner must pick one status bar and give the real addresses. | Owner | 21-global.md |
| The desktop network chip reads "Monad Testnet" on Testnet. The board lists this label as unconfirmed. | Owner | 21-global.md |
| The splash shows for at least 0.25 s and at most 1.2 s. The boards give no time. | Board | 21-global.md |
| The iOS steps sheet stores a dismissal only in `pwa-hide-popup-until`, which hides it for 7 days. | Board | 21-global.md |
| `PresetsOverlay` on mobile opens `/settings/presets`. The boards have no mobile dialog. | Board | 21-global.md |
| `fusion.css` sets `-webkit-font-smoothing: antialiased`. The boards use the browser default, so the text looks a little lighter. The foundation owns the choice. | Owner | 21-global.md |
| The owner must confirm the logged-out layouts. Portfolio and Settings show a gate card on desktop and a visible page title above the gate on mobile. | Owner | 18-portfolio.md, 20-settings.md, 21-global.md |
| The scenario `{"wallet":"loading"}` also holds the session in a wait state. The shell holds the wallet list with the `system` part `hold-wallets`. A wallet mock scenario that delays only the list would replace it. | Frontend | 21-global.md |
| The `reconnecting` event does not exist in `wsManager`. The adapter counts the disconnect events to show the retry count. | Backend | 21-global.md |

## Design system

| Item | Type | Doc |
|---|---|---|
| The kit loads Figtree weight 800 as well. The boards use it for hero numbers and the large buttons. | Board | 02-design-system.md |
| The boards have no overlapped pair icon. `PairIcon` shows the base logo. The `overlap` prop draws two logos if the owner asks for it. | Owner | 02-design-system.md |
| The underline variant of `Tabs` has no board. No screen uses it. | Board | 02-design-system.md |
| The mobile toast has no countdown bar. The desktop success toast has one unless the call sets `countdown: false`. | Board | 02-design-system.md |
| The busy spinner of a `Button` uses the light ring on the chip fill. The spec lists a dark ring, which is not visible on that fill. | Board | 02-design-system.md |
| `Sheet` depends on vaul 0.9.9. Test it on a real iPhone before launch. | Check | 02-design-system.md |
| The mobile success toast is 112 px high with the "View on explorer" link. The board draws 98 px. The link row has a 44 px touch target. | Board | 12-ticket.md |
| The stacked toast shows a plain plate behind the newest toast. The boards draw the older toast at 0.96 scale. | Board | 12-ticket.md |
| The close icon of an alert toast is 32 px with a 16 px glyph on desktop. The boards draw 28 px with an 18 px glyph. | Board | 14-alerts.md |
| The open mobile sheets sit about 2 px lower than the boards and bleed 4 to 6 px below the viewport. On desktop the right column text and the top bar text sit 1 px higher. The boards use `line-height: normal` and the type tokens use fixed values. | Frontend | 17-lend-detail.md |

## Data layer and endpoints

| Item | Type | Doc |
|---|---|---|
| The custody model of limit orders is open. `place` may need an approve step first. | Owner | 04-endpoints.md, 13-limit.md |
| The rule for the "Verified", "Known" and "Unknown" badge is open. The proposal: "Verified" is a token that Gwei reviewed, "Known" is a token on a public token list. | Owner | 04-endpoints.md |
| The rule for the New and Trending tabs is open. The adapter uses a proposal. New is 7 days old or less. A "Trending" token has volume that grows, at least $1,000 of it, and is not a stablecoin. | Owner | 04-endpoints.md, 10-markets.md |
| The owner answered "nothing yet" for `APPROVAL_MODE` ("exact") and `NATIVE_OUT` ("wmon"). Both behaviours exist behind the constants. | Owner | 03-data-layer.md |
| The Faucet tab shows on both networks. `NETWORK_FEATURES.testnet.faucet` is `false`, because claims always run on chain 143. The owner must confirm this. | Owner | 03-data-layer.md |
| The `limit` and `alerts` services have no backend. Every live method is an endpoint to build. | Backend | 03-data-layer.md |
| The `market` service has no source for the sparkline, the token safety rows, the badge, and the New and Trending tabs. The Token safety block stays hidden. | Backend | 03-data-layer.md, 04-endpoints.md |
| The recent trades have no `side` and no `trader`. The proxy `/api/pairs/[pairAddress]/trades` forwards them when the backend adds them. | Backend | 04-endpoints.md |
| The `portfolio` service has no source for the net worth history and the order history. | Backend | 03-data-layer.md, 18-portfolio.md |
| The backend must build `GET /api/session`, the authenticated watchlist and presets routes, the wallet name route, the alert routes and the limit routes. | Backend | 04-endpoints.md |
| The owner decides on the insecure routes. The routes are `GET /api/rpc/ws`, `POST /api/web-push/send`, `POST /api/web-push/sendlocal`, `POST /api/web-push/subscribe`, `POST /api/bundler/[network]` and `/api/favorites`. Also the backend `/api/user/settings/*`, the limits of `POST /api/rpc`, and the random routes `/api/market`, `/api/spot` and `POST /api/swaps/simulate`. | Owner | 04-endpoints.md |
| `src/config/network.ts` does not read the values `mainnet` and `testnet` of `NEXT_PUBLIC_NETWORK`. Its `DEFAULT_NETWORK` falls back to testnet for them. The API routes already read them. | Frontend | 04-endpoints.md |
| The proxy `/api/transactions/[address]` returns an empty list for Monad networks. No Monad history source exists. | Backend | 04-endpoints.md |
| Price impact is `unknown` for on-chain quotes. The aggregator contract has no impact field. The adapter shows a signed gap to the market price until the route returns a measured impact. Only a measured impact blocks an order or stops a quick buy. On live data neither happens until the quote route reports `priceImpactBPS` with `priceImpactSource: "quote"`. | Backend | 04-endpoints.md, 12-ticket.md |
| A USD price that has fewer than 3 significant digits as written counts as unknown, so the row reads "Price impact Unknown". The directory stores an exact stablecoin price of 1.000000 as "1", so it reads Unknown. `market.dir.ts` must keep the 6 decimal string of the feed. | Frontend | 12-ticket.md |
| `GET /api/tokens/search?q=<address>` returned 500 after 8 to 10 seconds in one test run. A token that the directory never loaded shows "Unknown" impact. | Backend | 04-endpoints.md |
| The live `book` adapter has no order book or depth source. Recent trades still use `GET /api/pairs/{pairAddress}/trades`. A live book needs a Gwei source. | Backend | 04-endpoints.md, 11-trade.md |
| The market list can price a token with a thin pool at a value that is not real. A balance of such a token can inflate the total. The UI needs a rule for it. | Owner | 04-endpoints.md |
| The Monad Testnet has no aggregator, Lend pool or faucet token. Swaps return `UNSUPPORTED_NETWORK` there. | Backend | 04-endpoints.md |
| The Turnkey adapters cannot run on a local machine, because the local environment holds dummy Turnkey values. Test them with a sandbox organization. | Check | 03-data-layer.md, 06-run-and-test.md |
| The mock adapters are all imported in `ServicesProvider.tsx`, so they stay in the production bundle. Load them on demand if the size matters. | Frontend | 03-data-layer.md |
| The files in `src/fusion/state/` must read slippage, presets and the quick buy amount through the `settings` hooks and keep no copy. | Frontend | 03-data-layer.md |
| Limit forms can still show `[min]` and `[max]` without size limits. Limit history can still show `[0x…]` without a transaction hash. | Board | 13-limit.md |

## Turnkey, login and settings

| Item | Type | Doc |
|---|---|---|
| Session length: the owner must choose. A short session makes "Welcome back" show often. | Owner | 05-turnkey.md |
| Private key import is not built. Turnkey needs the type before the frame loads, and the board has one frame. | Frontend | 05-turnkey.md |
| `linkProvider` uses `handleAddOauthProvider`. That kit helper can show its own page on Safari and phones. The popup path is headless. | Check | 05-turnkey.md |
| The login result has no field for "another account signed in". Add `accountMismatch` to `LoginResult` if the screen must warn. | Frontend | 05-turnkey.md |
| The content security policy allows `'unsafe-inline'` and `'unsafe-eval'` in `script-src`, because TradingView and Next need them today. Any script on the origin can then sign for all wallets. The path to remove them: a nonce for each request with `'strict-dynamic'`, then find the `eval` use of TradingView. Review ID SEC-F4. | Frontend | 05-turnkey.md, 91-review.md |
| "Export needs a passkey" is a client choice only. A script on the origin can export with the session stamp. A Turnkey policy that requires a WebAuthn stamp for `ACTIVITY_TYPE_EXPORT_WALLET` is the real control. Review ID SEC-F7. | Backend | 05-turnkey.md, 91-review.md |
| Facebook and Discord users may have no other method in their sub-organization. Keep the provider flags on in the dashboard until each user adds another method. | Owner | 05-turnkey.md, 19-login.md |
| Apple login creates a second account when the same person also uses email. Turnkey links Google only. | Backend | 05-turnkey.md |
| Gas: the plans use the estimate of the node. Monad bills the gas limit. The code adds no buffer. | Frontend | 05-turnkey.md |
| `getUserConfiguration` and `setUserUseReserveAsCollateral` live in `chain/abis.ts`, not in `POOL_ABI`. Move them when `src/config/lending.ts` changes. | Frontend | 05-turnkey.md |
| The Withdraw contract has no `token` field. The ERC-20 transfer works through `WithdrawPlanParams`. | Frontend | 05-turnkey.md |
| No mounted provider calls `recordAuthenticationResult`. The only caller is in `src/providers/index.tsx`, which no layout mounts. Move the callback to `src/app/root-providers.tsx`. | Frontend | 05-turnkey.md |
| `src/config/turnkey.ts` has no `passkeyConfig`, no `auth.methods` and no `walletConfig`. Its `oauthRedirectUri` points at the site root. Dashboard settings 10 and 11 add them. | Frontend | 05-turnkey.md |
| Wallet names stay on the device until the backend builds `PUT /api/user/wallets/{address}/name`. | Backend | 05-turnkey.md, 20-settings.md |
| Two boards show "session ended" in two layouts: the Return layout (N-Account-Login-Expired) and the one account card (N-Global-LoggedOut). The owner must pick one. | Owner | 19-login.md |
| After "Resend code" the six boxes are empty. The boards keep the old digits. The code clears them on purpose. | Board | 19-login.md |
| The resend timer counts down from 60 s. The boards show the fixed text "Resend in 0:42" and "Resend in 0:59". | Board | 19-login.md |
| Some login states have no board and no copy: "Could not log in. Try again.", "Could not send the code. Try again.", "Passkey not added. Try again." and "Too many codes were requested. Wait a minute and try again." | Board | 19-login.md |
| `/auth/return` with no sign-in started shows "Sign-in did not finish", "Something went wrong. Log in again." and a "Log in" button. The owner must confirm the copy. | Owner | 19-login.md |
| The grey rule for page primaries lives in `LoginOverlay`. The foundation can move it to `fusion.css` under `html[data-login-open]`. | Frontend | 19-login.md |
| `frame.tsx` can use the `onOpenAutoFocus` option of `Sheet` in place of `SheetFocus`. | Frontend | 19-login.md |
| Publish the Terms and Privacy pages. Then set `NEXT_PUBLIC_LINK_TERMS` and `NEXT_PUBLIC_LINK_PRIVACY`. The login panel hides the terms line until then. | Owner | 19-login.md |
| The boards use a fingerprint mark for a passkey on a saved row and a key mark on the session ended card and on "Add a passkey". | Board | 19-login.md |
| Welcome hides "Add a passkey" when the browser has no passkey support. No board shows that state. | Board | 19-login.md |
| With the scenario `welcome`, the mock portfolio shows $397.53 in the account pill. The board shows $0.00. Add the portfolio scenario `empty`. | Board | 19-login.md |
| A real Safari redirect to `/auth/return` needs a real Turnkey organization. It was not tested. | Check | 19-login.md |
| The resend button shows at once after a wrong or expired code, as the boards show. The server can answer with "rate limited". | Board | 19-login.md |
| Decide how to migrate users who signed in with Facebook or Discord before the buttons go. | Owner | 19-login.md |
| "Connect" on Email shows a toast that says the Email option is unavailable. No board draws the code step. | Board | 20-settings.md |
| The Auto fee switch of Preset 1 is on in the fixture. G-Settings shows it off and G-Presets shows it on. The editor hides the Auto fee block while `FEE_FIELDS_WIRED` is `false`. | Board | 20-settings.md |
| The error line of Import shows red. The N-Account-Import board draws it in a light neutral colour. The code keeps red. | Board | 20-settings.md |
| At 1440 x 900 the "Add passkey" button is 48 px high, as the board source says. The board image squeezes it to 40 px. | Board | 20-settings.md |
| At 1280 x 800 with 2 or more wallets, column 1 scrolls to the "Add passkey" button. The list shows at least 2 rows. | Board | 20-settings.md |
| Settings sync of the presets needs `GET` and `POST /api/user/settings/presets` with a check of the Turnkey session token. | Backend | 20-settings.md |
| The fee fields of a preset do not reach the `settings` service. `src/fusion/state/presetFees.ts` keeps them on the device and no trade reads them. | Frontend | 21-global.md |
| The presets editor hides Bribe, Priority, Auto fee and the fee rows while `FEE_FIELDS_WIRED` is `false` in `presets.tsx`. Add the fee fields to the presets contract, make the order flow read them, then set the flag to `true`. | Backend | 21-global.md |

## Markets

| Item | Type | Doc |
|---|---|---|
| "Trending" and "New" use the adapter proposal in live mode. They await the owner definition. The empty texts "Nothing is trending now" and "No new tokens now" are not on a board. | Owner | 10-markets.md |
| The live list sends a 24h change of about -97.4 to -97.9 for almost every token. The adapter sets every change at or below -90 to `null`. The backend must return a correct `priceChange`, then the limit in `repairChange` goes. | Backend | 10-markets.md |
| The sparkline endpoint `GET /api/tokens/sparklines` does not exist. The 7d column hides until it does. | Backend | 10-markets.md, 04-endpoints.md |
| The backend caps the swap count at 1,000. The page shows "1,000+". The backend must say what the cap means. | Backend | 10-markets.md |
| The desktop failed quick buy toast shows up to 3 lines of the reason. The desktop error toast has no board. | Board | 10-markets.md |
| The desktop success toast of a quick buy shows the short hash beside "View on explorer". This differs from the Swap rule, so the lead must confirm it. | Owner | 10-markets.md |
| The quick buy cancel toast reads "Quick buy cancelled". The ticket unit says "Buy cancelled" for the same event. The owner must confirm the copy. | Owner | 10-markets.md |
| The toast of a quick buy has two layouts: one line on desktop and "Paid ... MON" on a second line on mobile. The owner must confirm. | Owner | 10-markets.md |
| The mobile amount field takes the focus when the sheet opens. Test on a device that "Done" stays in view above the system keyboard. | Check | 10-markets.md |
| The empty state "No tokens to show" of the "All" tab is not on a board. | Board | 10-markets.md |
| The liquidity ranges follow the old store: High above $1M, Medium above $500K, Low above $100K. Most live tokens fall into "Very low". The owner must confirm the values. | Owner | 10-markets.md |
| The rows "Slippage 1%" and "Max price impact 5%" are read only. The owner must say if they link to the slippage settings. | Owner | 10-markets.md |
| The mobile row shows "Vol", "Liq", "MC" or "Swaps" below the symbol. A watched token shows a 12 px amber star after its symbol. FEATURES.md lists a security chip. The owner must confirm. | Owner | 10-markets.md |
| The owner must choose S1, S2 or S3 for the sheet that opens after a 450 ms hold on a mobile token row. The change notes recommend S1. | Owner | 10-markets.md |
| The owner must decide if desktop Markets and Lend use one row height. Markets uses 56 px and Lend uses 72 px. Both use 64 px list rows on mobile. | Owner | 10-markets.md, 16-lend.md |
| The desktop and mobile boards disagree on number formats. The code keeps one formatter. The owner must decide. | Owner | 10-markets.md |
| The search overlay on the Lend tab opens `/lend/<symbol>`. The Lend unit owns the path. | Board | 10-markets.md |
| The "Updated" text hides while the list shows old prices. The banner shows the age instead. | Board | 10-markets.md |
| The Security filter has no data. Its chips are off and the note says "No security scores yet". | Backend | 10-markets.md |
| The authenticated `/api/watchlist` does not exist. The Watchlist does not sync between devices until it does. | Backend | 10-markets.md, 04-endpoints.md |

## Trade

| Item | Type | Doc |
|---|---|---|
| The Token safety block stays hidden until `GET /api/tokens/{address}/safety` exists. Then set `SAFETY_ENDPOINT_READY` to `true` in `TokenInfo.tsx`. | Backend | 11-trade.md |
| The live token list has no badge, so a token select row shows no badge in live mode. | Backend | 11-trade.md |
| The chart in MON divides each bar by the WMON bar of the same time. Bars with no WMON bar use the nearest earlier one. | Board | 11-trade.md |
| The mobile interval chip opens a sheet. The board shows no menu. The owner must confirm. | Owner | 11-trade.md |
| The order book uses plain column labels by design. Trade shows the book only when the adapter reports one. | Board | 11-trade.md |
| The TradingView widget loads a blob stylesheet that `style-src` in `next.config.js` blocks. Add `blob:` to `style-src` to clear the console error. | Frontend | 11-trade.md |
| The TradingView widget draws its own "TV" mark. The library licence asks for it. | Board | 11-trade.md |
| The ticket reads `registrySymbol()` while the pair loads. Check the grey icons, the label "Loading" and the placeholder "0" against N-Trade-Loading. | Check | 11-trade.md |
| The Lite default on a WMON page is MON to USDC (F-Swap-Mobile). The F-Trade `view: lite` board shows USDC to WMON. The owner decides. | Owner | 11-trade.md, 12-ticket.md |
| In portfolio mock mode, mobile History rows show "View on explorer" on the date row. A row with no hash links to the wallet page on the explorer. | Board | 11-trade.md |
| `TradeMobile.tsx` cancels the shell padding around the Lite screen with `-mx-4 -mt-2`. Remove that when the ticket unit drops its padding. | Frontend | 11-trade.md, 12-ticket.md |
| The chart shows the base token in USD. A chart of the base token in the quote token (for example CHOG in WMON) does not exist yet. Raydium draws one from the two USD prices. | Frontend | 11-trade.md |
| The mobile chart label reads "MON / USD" on every pair, for example on CHOG / USDC. | Frontend | 11-trade.md |
| A limit order needs a pool for its two tokens. How the limit service fills an order decides which pairs work. | Backend | 11-trade.md, 13-limit.md |

## Ticket

| Item | Type | Doc |
|---|---|---|
| The success title reads "Swap complete" for Buy, Sell and Lite. The progress, error and cancel toasts follow the boards. The owner must confirm this split. | Owner | 12-ticket.md |
| The partial note differs on the boards. Desktop reads "Your 1,000 MON is now 1,000 WMON". Mobile reads "1,000 MON is now WMON". | Board | 12-ticket.md |
| In Pro, both token chips open the token list and a pick can open another pair (owner decision, 2026-11-28). No board draws it. We keep the pair select as deprecated code. | Board | 11-trade.md, 12-ticket.md |
| A quote failure that is not "no route" has no board. The ticket shows "Quote unavailable" and a hint line. | Board | 12-ticket.md |
| The rate on the boards is 0.03434. The mock quote gives 0.03444. The live quote gives the real rate. | Board | 12-ticket.md |
| Lite with a short allowance for a token that is not MON has no board. The code derives "Approve and swap 100 USDC". | Board | 12-ticket.md |
| An order book selection on mobile opens Buy. The owner must confirm that an ask row opens Buy. | Owner | 12-ticket.md |
| The trades list does not mark the new fill with "You". The trades feed needs the `trader` field. | Backend | 12-ticket.md |
| The state after a reload is not designed. After a failed Lite swap that followed a wrap, only the WMON balance remains. | Board | 12-ticket.md |
| The "failing" phase of the Lite card shows the failed steps for 1.6 s and keeps the old pay token and details. The boards show no timer. | Board | 12-ticket.md |
| The desktop Market and Limit tabs lock while an order submits. The board does not fade them. | Board | 12-ticket.md |
| The mock does not move balances after an order. The fix is in `mock/portfolio.ts`. | Frontend | 12-ticket.md |
| The live market list leaves USDC without a logo. The ticket takes the logo of `src/config/tokens.ts`. | Frontend | 12-ticket.md |
| The desktop success toast line "Received 2,903.70 WMON for 100 USDC" wraps to two lines. The owner decision keeps the long line. | Board | 12-ticket.md |
| The mobile Pro button sits 4 px lower (694) than on F-Trade-Mobile (690) in a state with details. | Board | 12-ticket.md |
| The quote route must return `route.splits`, `priceImpactBPS` and `estimatedGas`. The route bar stays hidden until then, and the impact row shows the gap to the market price. | Backend |
| The Lite card shows only an icon for the slippage. The desktop Pro ticket shows the value beside the gear. Add the value to the Lite card if the owner wants parity. | Owner | 12-ticket.md | 12-ticket.md, 04-endpoints.md |

## Limit

| Item | Type | Doc |
|---|---|---|
| The limit order service has no backend. The service is `mock` in development and `off` in production. | Backend | 13-limit.md |
| Amount format of a sell cancel toast: "1,000 WMON" (N-Limit-SellOrder) or "1,000.00 WMON" (N-Order-Toasts-Limit). | Owner | 13-limit.md |
| Line of a full fill on Trade: "3,030.30 WMON for 100.00 USDC" (N-Limit-Filled) or "is in your wallet" (N-Order-Toasts-Limit). | Owner | 13-limit.md |
| Close icon on a desktop success toast: the doc 04 boards show it and N-Order-Toasts-Limit shows none. | Owner | 13-limit.md |
| Close icon on a progress toast: N-Limit-SellOrder-Mobile shows one and the doc 04 rule says none. | Owner | 13-limit.md |
| Time zone of History: the boards show UTC. A live source shows the device zone. | Owner | 13-limit.md |
| Label of the balance note: "Reserved for open orders" (owner plan) or "in orders" (boards). | Owner | 13-limit.md |
| The place error line keeps `[max]` and `[min]` when the service sends no size limit. History rows keep `[0x…]` while a row has no hash. | Board | 13-limit.md |
| `OrderFundsCard` has no mount yet. The Portfolio balance rows and the Trade balance rows show the note with `InOrdersNote`. | Board | 13-limit.md |
| The Portfolio tables ignore the list and grid switch. The boards draw a grid of cards for each table. | Frontend | 13-limit.md, 18-portfolio.md |
| `OrderHistoryTable` shows every pair of the wallet. The `pair` prop stays reserved, because history rows carry a pair label and no token addresses. | Frontend | 13-limit.md |
| The open orders load error has a "Try again" button and no board. | Board | 13-limit.md |
| `LimitEvent` has no `txHash`. Add the optional field to `limitEventSchema`, so the toast link opens the fill transaction. | Backend | 13-limit.md |
| The history endpoint must include the status `partial`. | Backend | 13-limit.md |

## Alerts

| Item | Type | Doc |
|---|---|---|
| The alerts backend does not exist: the store, the routes, the price worker and the push sender. | Backend | 14-alerts.md |
| `/api/web-push/send` has no auth. Add auth and a rate limit, or remove the route. | Backend | 14-alerts.md, 04-endpoints.md |
| The macOS banner and the iPhone lock screen of N-Alerts-Fired are system views. `public/sw.js` shows them. | Board | 14-alerts.md |
| A fired push shows the system notification and the in-app toast together while Gwei is open. The board rule is the toast only. `public/sw.js` must skip `showNotification` when a visible window exists. | Frontend | 14-alerts.md |
| In development with a real login, the list shows three mock alerts with no "Example data" chip. A production build has the service `off`. | Board | 14-alerts.md |
| The alert toasts share the shell stack with the trade, swap and lend toasts. N-Alerts-Fired draws the toast at right 16, and the Trade Pro stack sits at right 436. | Board | 14-alerts.md |
| The desktop text says "Tap to trade." The owner has not confirmed the word for desktop. | Owner | 14-alerts.md |
| The mobile sheet has two states that no board draws. One is an installed iPhone app that has not asked for permission. The other is a browser with no Notification API. | Board | 14-alerts.md |
| The errors for notification setup, alert creation, load, removal and restore have no board. This includes the "Try again" action. | Board | 14-alerts.md |
| The list shows the price as the server stored it. The board rows for APR and CHOG show 4 decimals and the panel shows 6. | Board | 14-alerts.md |
| The list shows times in the device zone. The mock data uses UTC. | Board | 14-alerts.md |
| A desktop row shows the status in a right column from 1300 px. The word "Created" hides below 1400 px. | Board | 14-alerts.md |
| The rows for APR and CHOG show initials, because the mock token fixtures have no logo for them. | Board | 14-alerts.md |
| An alert fires on the price of the pair, not of the MON or USD chart toggle. Alerts on Testnet are not defined. | Owner | 14-alerts.md |
| Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. Without it, `enablePush()` rejects before it asks for permission. | Backend | 14-alerts.md |

## Faucet

| Item | Type | Doc |
|---|---|---|
| For an unknown error code, `reasonFor()` gives "Something went wrong. Try again in a moment." A `null` balance shows the dash. | Board | 15-faucet.md |
| The task asked for a gas faucet link for Testnet MON. The code has none. The owner must decide whether to add one. | Owner | 15-faucet.md |
| The desktop error toast shows two lines and cuts the rest. The mobile toast shows all of it. | Board | 15-faucet.md |
| The boards have no copy for the cooldown label, the "No market value" line, the read failure and the Testnet note. | Board | 15-faucet.md |
| The "Loading" state shows skeletons for the balance only. A claim can start while the balances load. | Board | 15-faucet.md |
| The error state takes about 7 seconds in development, because the query client retries a failed call 3 times. | Board | 15-faucet.md |
| The page shows letter tiles and not the logo of the test token. `FaucetRow.logoUrl` stays unused. | Board | 15-faucet.md |
| The owner must decide if Mainnet keeps "Test tokens · Get more". `NEXT_PUBLIC_FAUCET_ENABLED=false` removes the link and leaves "Test tokens". | Owner | 15-faucet.md, 16-lend.md |
| A development override that turns `faucet` off in the browser gives a hydration warning from the shell top bar. A production flag has no warning. | Frontend | 15-faucet.md |
| `mint` has no cap on chain. Add a server side limit before launch if the faucet stays. | Backend | 15-faucet.md |

## Lend

| Item | Type | Doc |
|---|---|---|
| The Lend list shows a position load error with "Try again" when the position call fails. The boards have no state for this. | Board | 16-lend.md |
| The Lend list and the detail page show an unavailable state on Testnet. The boards have no state for this. | Board | 16-lend.md, 17-lend-detail.md |
| The mobile Lend card does not show "Collateral off". The mobile board has no copy for it. | Board | 16-lend.md |
| A market with supply that the pool does not lend out keeps its "Borrow" button off, with the name "Borrowing is off for X". The boards have no copy for it. | Board | 16-lend.md |
| "Updated" shows the time of the last market answer. The board doc asks to confirm the source for "Updated" and "Earning". | Owner | 16-lend.md |
| "Updated" stays hidden until the first market answer. The boards show a clock time on the first load. | Board | 16-lend.md |
| A market with supply but no cash to borrow shows "All X is borrowed right now, so there is nothing to borrow." The boards have no copy for it. | Board | 17-lend-detail.md |
| The detail page shows a position load error with "Try again" when the position call fails. The boards have no state for this. | Board | 17-lend-detail.md |
| The lines "Not enough MON for the network fee.", "Signature cancelled, so the <action> was not sent." and "Nothing was sent." have no board. The mock has no scenario for the gas error or for a revert at the estimate. | Board | 17-lend-detail.md |
| A withdraw or a borrow that ends below 1.20 needs the checkbox "I understand this position could be liquidated". The boards have no copy for the checkbox or the drop line. | Board | 17-lend-detail.md |
| At 1024 to 1279 px the market header stacks "Example data" and "Test tokens" in one column. | Board | 17-lend-detail.md |
| On a 360 by 640 screen the detail page body scrolls inside its panel. The mobile sheets rely on the `Sheet` primitive for the focus trap. | Board | 17-lend-detail.md |
| The market popover rows show "0.00%" for a market with no supply, and the mobile picker shows a dash. | Board | 17-lend-detail.md |
| The board N-Global-LoggedOut-LendDetail-Mobile has `more: false`. The build keeps `more: true`. The owner decides if the board changes. | Owner | 17-lend-detail.md |
| The backend must downsample `GET /api/lending/rates` for the `period` values `1d` and `all`. The page asks for `1w` only and has no range control. | Backend | 17-lend-detail.md |
| Test the "Use as collateral" switch, a Withdraw "Max" and a Repay "Max" on chain 143 with a test wallet. | Check | 17-lend-detail.md |

## Portfolio

| Item | Type | Doc |
|---|---|---|
| The Lending summary can show "Example data" in all-mock mode. Open orders shows the chip only when `portfolio` is live and `limit` is mock. | Board | 18-portfolio.md |
| The board shows no test tokens in Balances. The page lists claimed test tokens last, with the tag "Test token" and no Trade button. The owner must confirm. | Owner | 18-portfolio.md |
| The fee row of Withdraw reads "Unavailable" with a "Retry" link when the quote has no fee. The board shows a fixed value. The mock has no scenario for it. | Board | 18-portfolio.md |
| The mobile board N-Portfolio-Tables-Mobile has no Breakdown tab. The page keeps the tab, as G-Portfolio-Mobile shows. | Board | 18-portfolio.md |
| On the Testnet chip, a test token withdrawal ends at "Nothing was sent." because the quote and the plan run on the network of the chip. | Frontend | 18-portfolio.md |
| The desktop dialog title is "Transfer" on the form and in the Deposit view. The mobile title is "Withdraw". | Board | 18-portfolio.md |
| The Deposit overlay opens the Deposit view with no switch. The Withdraw dialog has the switch. | Board | 18-portfolio.md |
| The net worth counts funds in orders. Lend supply and debt are not added. The owner must decide if they count. | Owner | 18-portfolio.md |
| The mobile Withdraw progress toast can wrap and shows a dismiss button. The shell owns this board difference. | Frontend | 18-portfolio.md |
| The net worth history snapshot job and the order history log do not exist. Set `HISTORY_ENDPOINT_READY` and `ORDERS_ENDPOINT_READY` when they do. | Backend | 18-portfolio.md |
| Test the Withdraw flow on Mainnet with a small amount. Send the first transaction alone. | Check | 18-portfolio.md |

## Review follow-ups

These items come from the review in 91-review.md. Each sits in a file that the fix groups did not own.

| Item | Type | Doc |
|---|---|---|
| The Lend form reads prices from `GET /api/lending` and accepts the stale cache. `getPosition` must expose the oracle price of each reserve. Review ID MON-F12. | Frontend | 91-review.md, 17-lend-detail.md |
| The Withdraw limit now takes 99% of the room, so "Can withdraw" reads 247.50 and 61.88 where the boards read 250.00 and 62.50. The owner must confirm the 1% change. Review ID MON-F3. | Owner | 91-review.md, 17-lend-detail.md |
| The `/api/favorites` routes are in memory and have no auth. The adapter no longer calls them. The owner left them as they are. Review ID DAT-F2. | Owner | 91-review.md, 04-endpoints.md |

## Run and test

| Item | Type | Doc |
|---|---|---|
| The Fusion mock scenarios do not cover the Turnkey secure frames. Test them on a deployed preview. | Check | 06-run-and-test.md |
| Run each login method once on a sandbox organization. Test Google, an email code for a new and an old address, and a passkey. Add the real error codes to `mapTurnkeyError`. | Check | 05-turnkey.md |
| Send a real transaction from each plan once, alone. Check the order of the steps and the receipt status. | Check | 05-turnkey.md |
