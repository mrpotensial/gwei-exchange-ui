# 01. Architecture

This file describes how the Fusion frontend works. Fusion is the v2 app in `src/fusion` with its routes in `src/app/(fusion)`. The shell holds the top bar, the tab bar, the status bar, the overlays and the stores. Every section page plugs into the shell. Read this file first when you add a page.
Linear ticket: STE-80.

## Routes

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/` | `next.config.js` (redirect) | None | None |
| `/markets` | `src/app/(fusion)/markets/page.tsx` | F-Markets | F-Markets-Mobile |
| `/trade` | `src/app/(fusion)/trade/page.tsx` | F-Trade | F-Trade-Mobile |
| `/trade/[base]` | `src/app/(fusion)/trade/[base]/page.tsx` | F-Trade | F-Trade-Mobile |
| `/lend` | `src/app/(fusion)/lend/page.tsx` | L2-Lend | L2-Lend-Mobile |
| `/lend/[market]` | `src/app/(fusion)/lend/[market]/page.tsx` | L2-Lend-Detail | L2-Lend-Detail-Mobile |
| `/portfolio` | `src/app/(fusion)/portfolio/page.tsx` | G-Portfolio | G-Portfolio-Mobile |
| `/settings` | `src/app/(fusion)/settings/page.tsx` | G-Settings | G-Settings-Mobile |
| `/settings/[section]` | `src/app/(fusion)/settings/[section]/page.tsx` | None | G-Settings-Mobile |
| `/faucet` | `src/app/(fusion)/faucet/page.tsx` | G-Faucet | N-Account-Faucet-Mobile |
| `/auth/return` | `src/app/(fusion)/auth/return/page.tsx` | N-Account-OAuth-Return | N-Account-OAuth-Return-Mobile |
| Not found, no route | `src/app/not-found.tsx` | N-Global-Error | N-Global-Error-Mobile |
| Not found, inside a route | `src/app/(fusion)/not-found.tsx` | N-Global-Error | N-Global-Error-Mobile |
| Page error | `src/app/(fusion)/error.tsx` | N-Global-Error | N-Global-Error-Mobile |
| Fatal error | `src/app/global-error.tsx` | N-Global-Error | N-Global-Error-Mobile |
| `/v1/...` | `src/app/v1/layout.tsx` and `src/app/v1/**` | None | None |

Each route file is a thin server component. It reads the route parameters and shows one section component. The section component reads the query with `useSearchParams()`.

### Route rules
- `/` redirects to `/markets` with a 307. The query string goes along, so an OAuth return on the root still works.
- `/trade` has no content. `TradeRedirect` opens the last pair of the device, or WMON / USDC. Other query values go along.
- `/trade/[base]` accepts a token address of 40 hex digits in any case. A registry symbol such as `/trade/WMON` redirects to its address. `MON` opens WMON.
- Any other `[base]` value shows `TradeInvalid`, which is `PairNotFound` (N-Trade-NotFound). It reads "Pair not found" and "<address> is not a valid token address." The amber button is "Go to Markets". "Search tokens" is a text button. The page does not call `notFound()`, because the page needs the text. `ErrorView` with `kind: invalid` shows only for the development switch `?__error=invalid`.
- `/lend/[market]` accepts a reserve symbol or a reserve address. The section canonicalises an address to the symbol.
- `/settings/[section]` accepts `linked`, `passkeys`, `network`, `wallet`, `presets` and `alerts`. Any other value is not found.
- `/faucet` is not found when `NEXT_PUBLIC_FAUCET_ENABLED=false`.
- `/auth/return` has no top bar, no status bar and no tab bar. `/dev/*` pages have no chrome and they scroll.
- The `/v1` layout calls `notFound()` in production. In development it mounts `V1Chrome` for the old pages.
- Each page that reads its query wraps its section in `<Suspense>`. The boundary sits in the page, so `redirect()` and `notFound()` still set the HTTP status.

### Redirects
`next.config.js` holds `redirects()`. Every legacy path has a permanent redirect, except `/`.

| Old path | New path |
|---|---|
| `/market`, `/home` | `/markets` |
| `/spot?address=A&pair=P` | `/trade/A` |
| `/spot` | `/trade` |
| `/swap?from=A&to=B` | `/trade/B?view=lite&from=A` |
| `/swap?to=B` | `/trade/B?view=lite` |
| `/swap` | `/trade?view=lite` |
| `/lend-market` | `/lend` |
| `/lend-market/[address]` | `/lend/[symbol]`, one rule for each reserve in `src/config/lending.ts` |
| `/lend-market/[other]` | `/lend/[other]` |

Next adds the old query values to the new URL. The `/spot` redirect leaves `address` and `pair` in the query. The Trade section must ignore them.

## Folders

| Folder | What it holds |
|---|---|
| `src/app/layout.tsx` | The root layout: `html`, `body` and `RootProviders`. Both Fusion and v1 use it. |
| `src/app/root-providers.tsx` | Query client, Turnkey provider and the WebSocket connection. |
| `src/app/(fusion)/` | The Fusion routes and their layout. It also holds the `/dev/*` tool pages. |
| `src/app/v1/` | The old routes for development. The layout checks the environment. `V1Chrome.tsx` has the version 1 chrome. |
| `src/fusion/shell/` | The app shell and the shared page parts. |
| `src/fusion/state/` | The zustand stores. |
| `src/fusion/sections/<unit>/` | One folder for each build unit. |
| `src/fusion/ui/` | The primitives. See 02-design-system.md. |
| `src/fusion/data/` | The services, the hooks and the mock data. See 03-data-layer.md. |

Fusion has no import from `src/components`, `src/stores` or `src/hooks`. It reuses `src/config`, `src/lib/rpc-transport.ts` and `src/providers` for the query client, the WebSocket and the Turnkey config.

## Providers

The providers nest in this order, from the outside in.

| Level | Provider | File |
|---|---|---|
| 1 | `QueryProvider` | `src/providers/query-provider.tsx` |
| 2 | `TurnkeyProvider` | `src/app/root-providers.tsx` |
| 3 | `WebSocketProvider` | `src/providers/websocket-provider.tsx` |
| 4 | `ServicesProvider` | `src/fusion/data/ServicesProvider.tsx` |
| 5 | `FusionShell` | `src/fusion/shell/FusionShell.tsx` |

Levels 1 to 3 live in the root layout. Levels 4 and 5 live in `FusionFrame`, which the (fusion) layout and `not-found.tsx` mount. `FusionFrame` also sets the `fusion-root` class, the tokens and the fonts.
`V1Chrome` adds `ThemeProvider`, `AuthProvider`, `StoreProvider` and `NotificationProvider`. It also keeps the v1 toaster, the loaders and the install popup there. Fusion does not mount them.
The root `html` element has the class `dark`. Fusion has no theme provider, so the page never flashes the light theme.

## Shell

The shell fills the viewport and never scrolls. `FusionShell` builds it.

The app opts into the translucent iOS status bar and `viewport-fit=cover`. Below 1024px the page area therefore starts 8px plus `env(safe-area-inset-top)` from the top, and a full screen page adds the same inset. The inset is 0 in a normal browser tab. Toasts and the update card add it as well.

| Part | File | What it does |
|---|---|---|
| Top bar | `TopBar.tsx` | 64px. Logo, nav, search field, network chip, settings, Deposit and the account pill or "Log in". From 1024px. |
| Nav | `TopBar.tsx` | Trade, Markets, Lend, Portfolio and Faucet. The Faucet item hides when the faucet flag is off. |
| Network chip | `network.tsx` | Chip and menu. A switch writes the device store and reloads the page. |
| Account menu | `AccountMenu.tsx` | The Wallets list, "New wallet" and "Log out". Desktop only. The pill name is "Account" and the short address, as for the mobile avatar. |
| Status bar | `StatusBar.tsx` | 32px. Connection, the preset chip, the footer ticker and the links. From 1024px. |
| Tab bar | `MobileTabBar.tsx` | Translucent pill that floats above the page. It has 4 tabs and shows below 1024px. |
| Mobile header | `MobileHeader.tsx` | `MobileTopBar`, the avatar, the Testnet chip and the "Log in" button. |
| Account sheet | `AccountSheet.tsx` | The mobile version of the account menu, with Network, Settings and "Log out". |
| Network sheet | `NetworkSheet.tsx` | Mainnet and Testnet on mobile. |
| Connection pill | `ConnectionPill.tsx` | Mobile pill above the tab bar when the connection is not live. |
| Gate | `Gate.tsx` | The logged-out block of Portfolio, Settings and Faucet. |
| `RequireSession` | `RequireSession.tsx` | Shows the children with a session and the gate without one. |
| `ErrorView` | `ErrorView.tsx` | The four error pages: `page`, `notfound`, `invalid` and `fatal`. |
| `OverlayHost` | `OverlayHost.tsx` | Mounts the overlays that many pages open. |
| `SystemEffects` | `SystemEffects.tsx` | The "/" key, the ended session, the install dialog and the update card. |

### Layout rules
- Desktop: the top bar is 64px and the status bar is 32px. The page area between them is `flex flex-1 flex-col min-h-0`. It has 8px of side padding and 8px at the bottom.
- Mobile: the page area has 16px of side padding and 8px at the top. The tab bar floats above it.
- A page fills the page area and scrolls only its own lists. Mobile lists such as Markets and Lend use `TABBAR_SPACE` (72px) of bottom padding. Settings and Portfolio add more space.
- Markets, Trade, Lend, Lend detail, Portfolio, Settings and Faucet have an `sr-only` `h1`. These pages omit the desktop title band. Mobile headers still show page or section titles where the layout uses them.
- The top bar has three columns. The centre column is `minmax(200px, 420px)`. The side columns never shrink below their content. At 1280px the search field is narrower than 420px and it is not on the page centre.
- From 1024px to 1279px the search field is an icon button. The three groups need the width. This is not in the boards. See "Open items".
- Each tab is 36px high and at least 44px wide. The selected tab shows its icon and label on amber. The other tabs show their icons. Select the active Trade tab on a pair page to cycle the Trade sections.
- The "Log in" button in the top bar is amber on `/markets` and `/lend`. It is grey on the other pages, because they have their own amber button. It is grey while the install dialog or the login overlay is open.
- The top bar shows the active wallet address and never the wallet name. Balances show "••••" when the user hides them.

### Toasts
The shell mounts one `Toaster`. Call `toast.success`, `toast.progress` or `toast.error` from `@/fusion/ui`. The desktop position depends on the route. Trade Pro uses `top: 68, right: 436`. Trade Lite uses `top: 76, right: 16`. Every other page uses `top: 68, right: 16`. Mobile toasts sit at the top of the screen.

### Footer ticker

The ticker shows up to 15 eligible tokens by 24h volume. Each token needs a logo and a price. The row repeats the list until it fills the bar. The ticker excludes names and symbols that contain `test`. It also checks each symbol against `TICKER_DENYLIST`. Both checks ignore case.

## Overlays

Overlays that many pages open mount once in the shell. Open them from any code with the functions in `src/fusion/state/overlays.ts`.

| Overlay | Open with | Props | Component file |
|---|---|---|---|
| `login` | `openLogin(props)` | `reason`, `expired`, `returnTo`, `savedAccountId` | `sections/login/overlays.tsx`, `LoginOverlay` |
| `welcome` | `overlays.open("welcome", props)` | `isNewUser` | `sections/login/overlays.tsx`, `WelcomeOverlay` |
| `deposit` | `openDeposit(props)` | `token` | `sections/portfolio/overlays.tsx`, `DepositOverlay` |
| `withdraw` | `openWithdraw(props)` | `token`, `wallet` | `sections/portfolio/overlays.tsx`, `WithdrawOverlay` |
| `search` | `openSearch(props)` | `query` | `sections/markets/overlays.tsx`, `SearchOverlay` |
| `tokenSelect` | `overlays.open("tokenSelect", props)` | `side`, `selected`, `exclude`, `onSelect` | `sections/trade/overlays.tsx`, `TokenSelectOverlay` |
| `pairSelect` | `overlays.open("pairSelect", props)` | `base`, `onSelect` | `sections/trade/overlays.tsx`, `PairSelectOverlay`. Deprecated: no code opens it (11-trade.md rule 33). |
| `presets` | `overlays.open("presets", props)` | `tab` | `sections/global/overlays.tsx`, `PresetsOverlay` |
| `slippage` | `overlays.open("slippage", props)` | `from`, `slippageBps`, `maxImpactBps`, `onChange` | `sections/global/overlays.tsx`, `SlippageOverlay` |
| `install` | The shell | None | `sections/global/overlays.tsx`, `InstallOverlay` |
| `update` | The shell | None | `sections/global/overlays.tsx`, `UpdateOverlay` |
| `account` | The mobile avatar | None | `AccountSheet.tsx` |
| `network` | The Testnet chip | None | `NetworkSheet.tsx` |

The host mounts an overlay only while it is open. It loads the code with a lazy import, so a page that never opens the overlay never loads it. The host passes the props to the component. The component can also read them with `useOverlay(name)`. To close an overlay, call `overlays.close(name)`.
The desktop account menu and the desktop network menu are popovers. The account pill and the network chip own them. They have no overlay name.
In development, add `?__overlay=search` to a URL to open an overlay when the page loads. Add `&__props={"query":"wm"}` for props. A production build ignores both.

## Stores

| Store | File | What it holds |
|---|---|---|
| Overlays | `state/overlays.ts` | Which overlay is open, and its props. No persistence. |
| Trade section | `state/trade.ts` | The mobile Trade section: `trade`, `transactions` or `tables`. `cycle()` moves to the next section. No persistence. |
| Last pair | `state/trade.ts` | `useLastPair()` and `useRememberPair()`. They read and write the device value of the `settings` service. |
| Trade view | `state/trade.ts` | `useTradeView()`, Lite or Pro. It is the hook of the `settings` service. |
| Book tap | `state/bookTap.ts` | `useBookTap`. Trade calls `tap(price, side)` on a book row. The ticket moves to Limit with that rate, then calls `clear()`. No persistence. |
| Preset fees | `state/presetFees.ts` | `usePresetFees`. The manual fee values of a preset while the user edits them. |

The `settings` service already persists Lite or Pro and the last pair in `gwei_trading_mode` and `gwei-last-pair`. A second persisted store would differ from it in mock mode. So the store file wraps the hooks and adds no copy.
The watchlist, presets, wallet names, hidden balances and the quick buy amount also live in the data layer.

## How a section plugs in

Each section folder in `src/fusion/sections/<unit>/` exports the names below. The route files and the overlay host import them.

| Unit | File | Export | Props |
|---|---|---|---|
| `markets` | `index.tsx` | `MarketsPage` | None |
| `markets` | `overlays.tsx` | `SearchOverlay` | `SearchOverlayProps` |
| `markets` | `ticker.tsx` | `StatusTicker` | `{ live?: boolean }` |
| `trade` | `index.tsx` | `TradePage`, `TradeInvalid` | `{ base: Address }`, none |
| `trade` | `overlays.tsx` | `PairSelectOverlay` (deprecated), `TokenSelectOverlay` | `PairSelectOverlayProps`, `TokenSelectOverlayProps` |
| `ticket` | `index.tsx` | `OrderTicket`, `SwapCard`, `useTicketLocked`, `openSlippagePopover` | `{ pair: PairRef; layout }` for the two forms |
| `limit` | `index.tsx` | `OpenOrdersTable`, `OrderHistoryTable`, `OrderFundsCard`, `InOrdersNote`, `LimitEventToasts`, `limitToast` | See 13-limit.md |
| `alerts` | `index.tsx` | `AlertBell`, `AlertsSettingsSection`, `AlertEventToasts`, `AlertsPanel` | `{ pair: PairRef }` for the bell, `{ layout }` for the others |
| `faucet` | `index.tsx` | `FaucetPage` | None |
| `lend` | `index.tsx` | `LendPage` | None |
| `lend-detail` | `index.tsx` | `LendDetailPage` | `{ market: string }` |
| `portfolio` | `index.tsx` | `PortfolioPage` | None |
| `portfolio` | `overlays.tsx` | `DepositOverlay`, `WithdrawOverlay` | `DepositOverlayProps`, `WithdrawOverlayProps` |
| `login` | `index.tsx` | `AuthReturnPage`, `ReturnView` | None, `{ mode, provider, onRetry, onBack }` |
| `login` | `overlays.tsx` | `LoginOverlay`, `WelcomeOverlay` | `LoginOverlayProps`, `WelcomeOverlayProps` |
| `settings` | `index.tsx` | `SettingsPage` | `{ section?: string }` |
| `global` | `overlays.tsx` | `PresetsOverlay`, `SlippageOverlay`, `InstallOverlay`, `UpdateOverlay` | The props types in `state/overlays.ts` |
| `global` | `presets.tsx`, `slippage.tsx` | `PresetsEditor`, `SlippageEditor` | `{ layout }` and the editor props |

### Markets stats and mobile rows

Desktop Markets shows 5 cards with 20px bold values. The labels are "24h volume", "24h swaps", "MON price", "Tokens listed" and "Trading pairs". The MON price card shows a 24h change badge when data exists.

Mobile Markets shows one card. It has a 22px extra bold MON price on the left and a change badge when data exists. The right side shows the values with "24h vol" and "swaps".

Mobile token rows are 64px high. The list uses `-mx-2 px-2`. A saved token has a 12px amber star after its symbol in place of a separate star column. On the mobile Trade pair header, the star adds or removes the token from the same Watchlist.

Hold a mobile token row for 450 ms with a finger or the main mouse button. A move of more than 8px cancels the hold. The sheet title is the token symbol. It shows "Add <SYMBOL> to Watchlist" or "Remove <SYMBOL> from Watchlist", plus "Open <SYMBOL>". The sheet uses `canQuickBuy` to show "Quick buy <amount> MON" for eligible tokens.

### Rules for a section page
1. Import the shell parts from `@/fusion/shell`. Import the primitives from `@/fusion/ui`. Read data only through the hooks in `@/fusion/data`.
2. Mark the file `"use client"` when it uses hooks. The route file is a server component.
3. Fill the page area. Use `flex min-h-0 flex-1 flex-col`. Do not set a viewport height.
4. Wrap a page that needs a session in `RequireSession`. Use `gate="portfolio"`, `gate="settings"` or `gate="faucet"`, or pass your own `GateProps`.
5. On mobile, start a list page with `MobileTopBar`. A page with its own header (Trade, Portfolio, Settings) builds it from `MobileAvatarButton`, `TestnetChip` and `MobileAccountSlot`.
6. Hide anything the user must not see when the faucet flag is off. Check `useFaucetAvailability().enabled`.
7. Open overlays through `state/overlays.ts`. Do not mount a second login, search, deposit or withdraw overlay in a page.
8. Use one amber button in a view. The top bar counts. Check the rule for the top bar "Log in" button above.
9. Add a Suspense boundary in the route file when the section reads `useSearchParams()`.

### Exports of the shell
`@/fusion/shell` exports these groups.
- Gates and errors: `RequireSession`, `Gate`, `GATES`, `ErrorView`.
- Mobile header: `MobileTopBar`, `MobileAvatarButton`, `MobileAccountSlot`, `TestnetChip`.
- Account and network: `WalletWorth`, `NetworkDot`, `NETWORKS`, `useNetworkSwitch`, `useAccountSummary`, `initialsOf`.
- Routes: `useShellRoute`, `useTradeHref`, `tradePath`, `navFor`, `NAV_ITEMS`, `TAB_ITEMS`, `TABBAR_SPACE`.
- Other: `LIVE_GREY`.
`tradePath(base, { quote, view, from })` builds a Trade link. Use it for every link to a pair.

## Backend integration
1. Set the Telegram and Docs links. See "Change the status bar links" in 21-global.md. Set `NEXT_PUBLIC_LINK_TERMS` and `NEXT_PUBLIC_LINK_PRIVACY` when the legal pages exist.
2. Register `/auth/return` as the OAuth redirect URI in Google Cloud and in the Apple Developer console. The Turnkey config still points at the site root.
3. Add the Turnkey frames to any proxy that rewrites the CSP. `next.config.js` allows `https://export.turnkey.com` and `https://import.turnkey.com` in `frame-src`.
4. Check the redirects with `curl -I`. `/lend-market/[address]` needs one rule for each reserve. The config reads the reserves from `src/config/lending.ts`.
5. Delete `src/app/v1` and the v1 folders when the owner approves the cut over. Remove the v1 only dependencies afterwards.

## Rules
- Fusion keeps one amber button in a view. `loginIsPrimary()` in `shell/routes.ts` decides it for the top bar.
- A switch of the network reloads the page. `NetworkChip` and `NetworkSheet` keep the strings "Switching" and "Switching reloads the page."
- Prices turn grey when the connection is not live. `StatusTicker` does it. Grey is not red or green.
- Log out has no confirm step. It goes to `/markets` and shows a toast that confirms the log out.
- A session that ended opens the "Welcome back" overlay with `expired: true`. `SystemEffects` does it.
- The account pill shows the active wallet address. The Wallets list shows the names.

## Open items
- The centre column of the top bar is not on the page centre between 1024px and 1429px. The boards define 1440px only. The owner must confirm the icon button below 1280px.
- Telegram and Docs have no URL yet. Their icons show in the status bar, but they are not links.
- The `/spot` and `/swap` redirects leave the old query values in the URL.
- The errors for wallet creation, wallet switch, log out and network switch have no board. The shell uses "Nothing changed. Try again." as the line for three of them.
- The development tools (the Next.js indicator and the React Query button) cover the corners in screenshots.
