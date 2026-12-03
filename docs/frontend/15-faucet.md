# 15. Faucet

The faucet gives test tokens to the active wallet. It owns the route `/faucet`. A user with no session sees the gate "Log in to claim test tokens". The faucet shows on Mainnet and on Testnet, but each claim runs on Monad Mainnet (chain 143).
Linear ticket: STE-80. Board docs: `design-v2/docs/09-account.md` (G-Faucet, N-Account-Faucet-Mobile) and `design-v2/docs/10-global.md` (N-Global-LoggedOut-Faucet, N-Global-LoggedOut-Faucet-Mobile).

## Routes
| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/faucet` | `src/app/(fusion)/faucet/page.tsx` | G-Faucet | N-Account-Faucet-Mobile |
| `/faucet` with no session | same file | N-Global-LoggedOut-Faucet | N-Global-LoggedOut-Faucet-Mobile |

The route file wraps `FaucetPage` in `<Suspense>`. It calls `notFound()` when the registry mode of `faucet` is `off`. `NEXT_PUBLIC_FAUCET_ENABLED=false` sets that mode.

On mobile, the tab bar marks "Lend" as active on the faucet page. The "Test tokens · Get more" link on Lend opens the faucet. The back link "Lend" returns to `/lend`.

## Components
All files are in `src/fusion/sections/faucet/`.

| Component | File | What it does |
|---|---|---|
| `FaucetPage` | `index.tsx` | Cross-unit export. No props. Shows `FaucetGate` with no session and the page with a session. Shows the not found view when the flag is off. It waits one paint, so the first paint matches the server. Mounts `FaucetDesktop` and `FaucetMobile` with one controller. CSS shows one of them from 1024px. |
| `FaucetGate` | `gate.tsx` | The logged-out page. Desktop uses `Gate` from the shell. Mobile has its own layout, because the board puts the back link "Lend" above the title. |
| `useFaucet` | `use-faucet.ts` | Controller. Reads the token rows and the gas state. Runs the refresh, the cooldown clock and the claim. Shows the toasts. |
| `FaucetDesktop` | `desktop.tsx` | Intro note with the refresh button, no-gas banner, two groups of three cards, gas note. The card area scrolls only when the window is too short. |
| `FaucetMobile` | `mobile.tsx` | Header with the back link and the refresh button, title, intro note, no-gas banner, the groups as rows. The list scrolls inside its area and stops above the tab bar. |
| `RefreshButton`, `IntroNote`, `NoGasBanner`, `GasNote`, `LetterTile`, `ClaimButton`, `BalanceSkeleton` | `parts.tsx` | Parts that desktop and mobile share. |
| `groupRows`, `balanceText`, `usdText`, `claimLabel`, `reasonFor`, `failedLine`, `staticRows` | `model.ts` | Pure functions for the groups, the card copy, the failure reason and the cards before the first read. |

The page uses the kit parts `Button`, `ErrorState`, `Skeleton`, `toast` and the icons `IconInfo`, `IconWarning` and `IconChevronLeft`. It opens Deposit only through `openDeposit` from `src/fusion/state/overlays.ts`. The desktop logged-out gate is `Gate` from the shell.

## Data
| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Token cards, balances, cooldown | `faucet.listTokens()` (`useFaucetTokens`) | live | `FAUCET_TOKENS` and one `balanceOf` multicall on chain 143 |
| "Needs MON for gas" and the no-gas banner | `faucet.getGasState()` (`useFaucetGas`) | live | `getBalance` on chain 143 and the gas estimate |
| Claim | `faucet.planClaim()` (`useClaim`) | live | `mint(to, amount)` on the test token, signed with the session key |
| Flag and network | `useFaucetAvailability()` | live | `NEXT_PUBLIC_FAUCET_ENABLED` and `NETWORK_FEATURES` |
| Session | `useIdentity()` | live | Turnkey session |

The page never calls `fetch`. A balance that the wallet read cannot give is `null`. The page then shows the dash for both the balance and the USD line. With a wallet read the page shows the real balance. The test tokens have no market value, so the live service gives no USD value (`usd` is `null`). Under a real balance the page then shows "No market value" and not the placeholder. Only the mock `funded` scenario shows USD values, from the static config price. A real zero shows as "0.00" in grey. Skeletons show only while a read is in flight. A wallet with no address yet shows the dash.

A claim has one step, `mint`. The explorer link of the toast always uses the Mainnet explorer, because the claim runs on chain 143.

## States
Set the scenario in the browser console, then reload (see 06-run-and-test.md). Every example uses `{"*":"mock"}` for `fusion:data`. Add `"auth":"loggedIn"` to each scenario.

| State | How to see it | Board |
|---|---|---|
| Default, no balances (dash) | `{"auth":"loggedIn"}` | G-Faucet, N-Account-Faucet-Mobile |
| Balances from a wallet read | `{"auth":"loggedIn","faucet":"funded"}` | G-Faucet after a claim |
| No gas | `{"auth":"loggedIn","faucet":"noGas"}` | `noGas: true` of both boards |
| Claim failed | `{"auth":"loggedIn","faucet":"claimError"}`, then select "Claim 0.1 tWBTC" | `claimError: true` of both boards |
| Loading | `{"auth":"loggedIn","faucet":"loading"}`, or select the refresh button | `loading: true` of both boards |
| Cooldown | `{"auth":"loggedIn","faucet":"cooldown"}`. The tUSDC2 button waits 60 seconds. | No board |
| Read failed | `{"auth":"loggedIn","faucet":"error"}`. The error shows after about 7 seconds, because the query client retries 3 times. | No board |
| After a claim | Select a claim button in the default state | Toast "Claimed 1,000 tUSDC2" |
| Testnet | Set `localStorage["gwei-selected-network"]` to `monad-testnet` | No board |
| Logged out | `{"auth":"loggedOut"}` | N-Global-LoggedOut-Faucet, N-Global-LoggedOut-Faucet-Mobile |

The `expired: true` state of the desktop logged-out board is not part of this page. The shell opens the "Welcome back" dialog when a session ends.

## Backend integration
1. Keep `faucet` in `live` mode. The faucet needs no backend.
2. Set `NEXT_PUBLIC_FAUCET_ENABLED=false` in the production build to remove the faucet. The top bar tab, `/faucet` and every "Get test tokens" button then hide.
3. Check that the public RPC for chain 143 answers the multicall. The page shows a read error when it does not.
4. Add a server side limit to `mint` before launch if the faucet stays. `mint` has no cap on chain. The client cooldown in `src/fusion/data/chain/faucetClaims.ts` stops only a user who does not clear the device storage.

## Rules
1. The page has one amber button at most. "Deposit MON" in the no-gas banner is that button. In the gas note it is a secondary button. The claim buttons are always secondary.
2. Claims run on Mainnet (chain 143), also when the network chip says Testnet. On Testnet the intro note adds the line "Test tokens live on Monad Mainnet. Claims run there."
3. One claim runs at a time. One session key signs, so two claims would share a nonce. While a claim runs, the page dims the other claim buttons and turns them off (`aria-disabled`). The button of the claim in progress reads "Claiming".
4. The claim button reads "Claim 1,000 tUSDC2" on desktop and "Claim 1,000" on mobile. Without MON it reads "Needs MON for gas" on desktop and "Needs MON" on mobile. The button keeps its `--chip` fill (`#1E1E26`) and uses `--text-2` (`#9B9DA9`).
5. A claim that works shows the toast "Claimed 1,000 tUSDC2" with "View on explorer". On desktop it is the pill at the bottom centre. The balance updates at once, because the runner reloads the `faucet` queries.
6. A claim that fails shows the toast "Claim failed" with a line such as "0.1 tWBTC was not claimed. It reverted.". `reasonFor()` in `model.ts` maps the error code to that reason. An unknown error uses "Something went wrong. Try again in a moment.".
7. "Retry" starts the same claim again. A claim blocked by the cooldown has no "Retry".
8. The no-gas banner and "Needs MON for gas" show when `getGasState()` returns `hasGas: false`. While the call runs, or when it fails, the page assumes the wallet has gas. The claim then reports a real gas error.
9. The cooldown clock ticks once a second, and only while a token waits. A button in cooldown is off and reads "Claim again in 0:59" on desktop and "Wait 0:59" on mobile.
10. Desktop and mobile both mount. CSS shows one of them at the 1024px breakpoint. There is no page scroll.
11. The logged-out gate copy comes from `GATES.faucet` in the shell. While the session loads, the page area stays empty, so the gate does not flash.
12. The page has a screen-reader heading. Desktop starts with the intro note or the logged-out gate card. Mobile keeps the visible title below the back link.
13. Desktop balance text sits directly on the claim card. Each 72 px mobile claim row has its own card. The intro note, no-gas banner and gas note use separate cards. These cards use `--panel` (`#101117`).
14. The mobile list reserves 72 px at the bottom for the pill-shaped tab bar. Each item is 36 px high and at least 44 px wide. The active item has an amber fill and a label. The other items show icons. The tab bar has 24 px of blur and uses solid `--panel` if blur is unavailable or the user prefers reduced transparency.

## Open items
1. The boards have no copy for the fallback reason for an unknown claim error.
2. The task asks for a gas faucet link for testnet MON. The code has none. Claims run on chain 143 and need Mainnet MON, so a Testnet MON link would not help. The owner must decide whether to add one.
3. The desktop error toast shows two lines and cuts the rest. The reasons in `reasonFor()` are short, so they fit. The mobile toast wraps and shows all of it.
4. The boards have no copy for these states. The cooldown label reads "Claim again in 0:59", and "Wait 0:59" on mobile. A real balance with no price reads "No market value". A read error shows "Try again". The Testnet note has its own line.
5. The "Loading" state shows skeletons for the balance only. The card names and the claim buttons come from the static config, so a claim can start while the balances load.
6. The error state takes about 7 seconds in development, because the global query client retries a failed call 3 times.
7. The faucet toasts pass `placement: "bottom-centre"`, so on desktop they sit 56 px above the bottom edge, over the status bar, as in G-Faucet. The success toast is the pill (`layout: "pill"`) with a close icon and no countdown bar. Mobile shows the standard card at the top.
8. The page shows letter tiles and not the logo of the test token. The boards draw letters. `FaucetRow.logoUrl` stays unused.
9. The Deposit dialog shows its own "Get test tokens" button. It stays on screen when the dialog opens over the faucet page.
10. A development override that turns `faucet` off in the browser only gives a hydration warning in the console. The server still draws the top bar tab, and the first client paint drops it. The warning comes from the shell top bar, not from this page. A production flag is read on the server, so it has no warning.
