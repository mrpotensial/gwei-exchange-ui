# 21. Global

The global unit holds the parts of Fusion that no single page owns. It covers the account menu and sheet, the network menu and sheet, and the connection status. It also covers the error pages, the splash screen, the install dialog, the update card and the "Trading presets" and slippage editors. The shell files in `src/fusion/shell` and the two service workers belong to it. Every user sees these parts, with or without a session.
Linear ticket: STE-80. The shell design is in 01-architecture.md. The board specs are in `design-v2/docs/10-global.md`, G-Presets and G-Slippage in `design-v2/docs/05-order-states.md`, and G-PWA-Mobile in `design-v2/docs/09-account.md`.

## Routes

The unit owns no page route. It owns the four error files and the layout.

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| Every Fusion route (layout) | `src/app/(fusion)/layout.tsx` | N-Global-AccountMenu | N-Global-AccountSheet-Mobile |
| Page error | `src/app/(fusion)/error.tsx` | N-Global-Error | N-Global-Error-Mobile |
| Not found, no route | `src/app/not-found.tsx` | N-Global-Error | N-Global-Error-Mobile |
| Not found, inside a route | `src/app/(fusion)/not-found.tsx` | N-Global-Error | N-Global-Error-Mobile |
| Fatal error | `src/app/global-error.tsx` | N-Global-Error | N-Global-Error-Mobile |

The legacy `/v1` layout calls `notFound()` in production. It uses `V1Chrome` in development. The guard is in `src/app/v1/layout.tsx`.

## Components

| Component | File | What it does |
|---|---|---|
| `FusionShell` | `src/fusion/shell/FusionShell.tsx` | Builds the shell. Mounts the toasts, the overlays, `SystemEffects`, `ServiceWorkerRegistrar`, `LimitEventToasts`, `AlertEventToasts` and `Splash`. |
| `Splash` | `src/fusion/shell/Splash.tsx` | Shows the two blobs and the "gwei" wordmark until the session check answers. |
| `StatusBar` | `src/fusion/shell/StatusBar.tsx` | Shows the connection, the preset chip, `StatusTicker` and the links. The preset chip reads "Slippage" and the slippage of the active preset, for example "Slippage 0.5%". The link icons are the v1 footer icons from `react-icons`. The four icons always show. An icon with no URL is not a link. See "Change the status bar links". |
| `MobileTabBar` | `src/fusion/shell/MobileTabBar.tsx` | Shows the 4 mobile navigation items in a pill near the bottom of the screen below 1024 px. |
| `ConnectionSignal` | `src/fusion/shell/ConnectionSignal.tsx` | Sets `data-connection` on `<html>` while the connection is not live and holds the grey rule for the class `LIVE_GREY` (`fu-live-grey`). |
| `ConnectionPill` | `src/fusion/shell/ConnectionPill.tsx` | Shows "Reconnecting" or "Offline. Prices paused." in a 44 px pill with a solid `--panel` fill above the tab bar on mobile. |
| `AccountMenu` | `src/fusion/shell/AccountMenu.tsx` | Shows the account pill and the Wallets list on desktop. |
| `AccountSheet` | `src/fusion/shell/AccountSheet.tsx` | Shows the Wallets list, Network, Settings and "Log out" on mobile. |
| `NetworkChip`, `NetworkSheet` | `src/fusion/shell/network.tsx`, `NetworkSheet.tsx` | Show the network menu on desktop and the network sheet on mobile. The desktop chip reads "Monad" on Mainnet and "Monad Testnet" on Testnet. |
| `devHold` | `src/fusion/shell/devHold.ts` | Reads the `system` scenario parts `hold-logout`, `hold-network` and `hold-wallets`. They keep a short board state on screen (see States). A production build ignores them. |
| `ErrorView` | `src/fusion/shell/ErrorView.tsx` | Shows the four error pages: `page`, `notfound`, `invalid` and `fatal`. No route uses `invalid` today (see States). |
| `SystemEffects` | `src/fusion/shell/SystemEffects.tsx` | Opens the search, the session dialog, the install dialog and the update card. |
| `PresetsOverlay` | `src/fusion/sections/global/overlays.tsx` | Shows the "Trading presets" dialog. On mobile it opens `/settings/presets`. |
| `SlippageOverlay` | `src/fusion/sections/global/overlays.tsx` | Shows the slippage sheet on mobile and a 360 px dialog on desktop. |
| `InstallOverlay` | `src/fusion/sections/global/overlays.tsx` | Shows the install dialog, the install sheet or the iOS steps sheet. |
| `UpdateOverlay` | `src/fusion/sections/global/overlays.tsx` | Shows the "Update available" card. |
| `PresetsEditor` | `src/fusion/sections/global/presets.tsx` | Shows the preset tabs and fields. The dialog and Settings both use it. While `FEE_FIELDS_WIRED` in `presets.tsx` is `false`, it shows only the slippage field and "Set active" on one row. The editor has no name field: the tabs read Preset 1, Preset 2 and Preset 3. The Bribe field, the Priority group, the Auto fee block and the manual fee note stay hidden. |
| `SlippageEditor` | `src/fusion/sections/global/slippage.tsx` | Shows the slippage and max price impact fields. The ticket popover and the sheet both use it. |
| `DialogFrame`, `SheetFrame` | `src/fusion/sections/global/frame.tsx` | Hold the Radix dialog and the vaul sheet with the board values. |
| `DraftField`, `Toggle` | `src/fusion/sections/global/fields.tsx` | The field has a `--chip` fill and a default height of 48 px. The mobile "Max price impact" field is 56 px high. The switch is 52 px wide and uses `--chip` when off. |

### Exports for other units

| Export | Props | Used by |
|---|---|---|
| `PresetsEditor` | `{ layout: "desktop" or "mobile", initialTab?: 0, 1 or 2 }` | Settings |
| `SlippageEditor` | `{ value, maxImpact, onChange, layout, focusImpact?, headerEnd?, renderTitle? }` | The order ticket popover |
| `PresetsOverlay`, `SlippageOverlay`, `InstallOverlay`, `UpdateOverlay` | Props in `src/fusion/state/overlays.ts` | `OverlayHost` |
| `LIVE_GREY` | The class name `fu-live-grey`. Add it to a price or a 24h chip. It turns grey while the connection is not live. | Trade, Markets |
| `useIsLive()` | Returns false when the connection is offline or in a retry. Use it only when a class does not fit. | Any page |

`SlippageEditor` takes `value` and `maxImpact` in basis points. `onChange` gets `{ slippageBps, maxImpactBps }`. The editor does not draw the popover. The caller draws it with 20 px of padding and 360 px of width. The max price impact blocks the order only on an impact that the route measured. On an estimate it warns.
`PresetsEditor` draws no heading and no panel. The Settings section shows the heading "Trading presets" on the page surface. On mobile, its row is a separate 64 px card that opens the section screen.

### Mobile tab bar

The tab bar offers "Trade", "Markets", "Lend" and "Portfolio". Each item is 36 px high and at least 44 px wide. The active item uses amber with a dark icon and label. The other items show only their icons and keep their names for screen readers. Settings marks "Portfolio" active. Faucet marks "Lend" active.

The 46 px pill sits 14 px above the bottom safe area. `.fu-pill-bar` uses the fill `rgba(8, 8, 14, 0.24)`, 24 px blur and 160% saturation. It has a 1 px white border at 10% opacity and a shadow. The fill switches to solid `#15151f` if the browser lacks blur support or the system requests reduced transparency. Scroll areas can reserve 72 px with `TABBAR_SPACE` from `src/fusion/shell/routes.ts`.

## Data

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Connection status | `system.getConnection()`, `subscribeConnection()` | live | The WebSocket manager and the browser online events |
| "Reconnect" | `system.reconnect()` | live | `wsManager.connect()`. The mock goes through "Reconnecting" to live. Add the part `stuck` and the retry fails. |
| Install and update state | `system.getPwaState()`, `subscribePwa()` | live | `beforeinstallprompt` and the service worker registration |
| "Install" | `system.promptInstall()` | live | The saved `beforeinstallprompt` event |
| "Not now", close | `system.dismissInstall()` | live | The local key `pwa-hide-popup-until` |
| "Update" | `system.applyUpdate()` | live | Posts `SKIP_WAITING` and reloads the page |
| "Later" | `system.dismissUpdate()` | live | The local key `pwa-update-dismissed` |
| Presets | `settings.getPresets()`, `updatePreset()`, `setActivePreset()` | live (device store) | The key `fusion:presets` |
| Wallets list, switch, "New wallet" | `wallet.list()`, `setActive()`, `create()` | live | Turnkey and the device name store |
| Net worth of one wallet | `portfolio.getNetWorth(address)` | live | `/api/balances` |
| Log out | `auth.logout()` | live | Turnkey `logout()` |
| Network | `settings.getNetwork()`, `setNetwork()` | live | The key `gwei-selected-network`. A switch reloads the page. |

The status bar ticker comes from the `market` service through `StatusTicker` in the markets unit. It shows up to 15 eligible tokens by 24h volume. See 10-markets.md for the filters.

## States

Add scenarios with `localStorage["fusion:scenario"]`, for example `{"auth":"loggedIn","system":"offline"}`. Set `localStorage["fusion:data"]` to `{"*":"mock"}` first. See 06-run-and-test.md.
In a development build, add `?__overlay=<name>` to a URL to open an overlay. Add `?__error=page|notfound|invalid|fatal` to show an error page. Add `?__splash=1` to keep the splash on screen. A production build ignores all three.

| State | How to see it | Board |
|---|---|---|
| Account menu open | Scenario `{"auth":"loggedIn"}`. Select the account pill. | N-Global-AccountMenu |
| Wallet switching | Add `"wallet":"switching"`. Select "Wallet 2". The active row keeps full colour and its check. Only the other rows and "New wallet" turn grey. | N-Global-AccountMenu `menu: switching` |
| Wallet creating | Add `"wallet":"creating"`. Select "New wallet". Both wallet rows keep full colour. | N-Global-AccountMenu `menu: creating` |
| Wallet list wait | Add `"system":"hold-wallets"`. Remove the part to end the wait. The Wallets list shows its skeleton. | N-Global-AccountMenu `menu: loading` |
| Logging out | Add `"system":"hold-logout"` (1500 ms) or `"hold-logout-6000"` (6000 ms). Select "Log out". The request starts after the hold. | N-Global-AccountSheet-Mobile `sheet: loggingout` |
| Network switching | Add `"system":"hold-network"` or `"hold-network-6000"`. Select the other network. The page reloads after the hold. | N-Global-Network `net: switching`, N-Global-Network-Mobile, N-Global-AccountSheet-Mobile `netSw` |
| Imported wallet | Add `"wallet":"imported"`. | N-Global-AccountMenu `imported: true` |
| Balances hidden | Hide balances in Settings. Every balance shows "••••". With all services mock the device key `gwei-hide-balances` does not apply, so hide them in Settings, or set `settings=live`. | N-Global-AccountMenu `hidden: true` |
| Account sheet | Scenario `{"auth":"loggedIn"}` below 1024 px. Select the avatar. | N-Global-AccountSheet-Mobile |
| Connection reconnecting | Add `"system":"reconnecting"`. | N-Global-Connection `status: reconnecting` |
| Connection offline | Add `"system":"offline"`. Select "Reconnect": it shows "Reconnecting" and then live. | N-Global-Connection `status: offline`, N-Global-Connection-Mobile |
| Reconnect fails | Add `"system":"offline+stuck"`. Select "Reconnect": it returns to "Offline". | N-Global-Connection `status: offline` |
| Prices grey | Add `"system":"offline"` or `"reconnecting"`. Every element with `fu-live-grey` turns grey. The status bar ticker does it itself. | N-Global-Connection, N-Global-Connection-Mobile |
| Not found | Open any unknown path. | N-Global-Error `kind: notfound` |
| Invalid token | Open `/trade/0x3bd359c1119da7da1d913d1c4d2b7c461115433`. The Trade page shows its own "Pair not found" card. The Trade board N-Trade-NotFound wins for this route. Add `?__error=invalid` in development to see `ErrorView kind=invalid`. | N-Trade-NotFound, N-Global-Error `kind: invalid` (development only) |
| Page error | Add `?__error=page` in development. A thrown error in a page shows it in production. | N-Global-Error `kind: page` |
| Fatal error | Add `?__error=fatal` in development. | N-Global-Error `kind: fatal` |
| Network menu | Select the network chip. | N-Global-Network |
| Testnet chip | Set `localStorage["gwei-selected-network"]` to `monad-testnet`. Open a page below 1024 px. | N-Global-Testnet-Mobile |
| Install dialog | Add `"system":"pwa"`. Wait 8 s, or add `?__overlay=install`. | N-Global-PWA, G-PWA-Mobile |
| iOS steps sheet | Add `"system":"pwa-ios"`. Wait 8 s. | N-Global-PWA-iOS-Mobile |
| Update card | Add `"system":"update"`. | N-Global-Update, N-Global-Update-Mobile |
| Update running | Select "Update" with the scenario `update`. The label reads "Updating" for 1.5 s. | N-Global-Update `upd: updating` |
| Presets dialog | Select the preset chip in the status bar. | N-Global-Presets-Open, G-Presets |
| Slippage | Open `?__overlay=slippage&__props={"from":"icon","slippageBps":600,"maxImpactBps":500}`. | G-Slippage, N-Global-Slippage-Mobile |
| Slippage from "Adjust" | Set `"from":"adjust"` in the props. | N-Global-Slippage-Mobile `from: adjust` |
| Splash | Add `?__splash=1` in development. It shows for about 0.3 s at each page load. | N-Global-Splash, N-Global-Splash-Mobile |

## Service workers

`/sw.js` is the one worker for the scope "/". `ServiceWorkerRegistrar` registers it in a production build and checks for an update every hour.
`/notification-sw.js` only imports `/sw.js`, so older push subscriptions get the same code. Do not register both files in new code.
A new worker waits. The worker does not call `skipWaiting` when it installs. The update card posts `SKIP_WAITING` when the user selects "Update".
The push handler shows the notification. It reads the alert from the payload field `alert` or from `data.alert`, and the price from `price` or `data.price`. It then posts `{ type: "fusion:alert-fired", alert, price }` to each visible window. The alerts service listens for this message.

## Backend integration

1. Set the Telegram and Docs links (see "Change the status bar links"). Set `NEXT_PUBLIC_LINK_TERMS` and `NEXT_PUBLIC_LINK_PRIVACY` when the legal pages exist.
2. Send the alert push payload as `{ title, body, url, alert, price }`. The worker posts `alert` and `price` to the page. The live alerts adapter already registers `/sw.js`.
3. Add the fee fields to the presets contract and make the order flow read them. Then set `FEE_FIELDS_WIRED` to `true` in `presets.tsx`. See the open items.
4. Add a `reconnecting` event to `wsManager`, so the status bar shows the real retry count. Today the adapter counts the disconnect events.

### Change the status bar links

The status bar shows four icons on the right: X, Telegram, Discord and Docs. Each icon reads its URL from `SOCIAL_LINKS` in `src/fusion/shell/links.ts`.

| Icon | Variable | Default |
|---|---|---|
| X | `NEXT_PUBLIC_LINK_X` | `https://x.com/GweiExchange` |
| Telegram | `NEXT_PUBLIC_LINK_TELEGRAM` | None |
| Discord | `NEXT_PUBLIC_LINK_DISCORD` | `https://discord.gg/gwei-exchange` |
| Docs | `NEXT_PUBLIC_LINK_DOCS` | None |

An icon with a URL opens it in a new tab. An icon with no URL shows, but it is not a link, and screen readers skip it.

To change a link for one deployment:

1. Set the variable to the full URL, for example `NEXT_PUBLIC_LINK_TELEGRAM=https://t.me/<group>`. Use `.env.local` for local work. Use the project settings of the host for a deployment.
2. Build the app again. Next.js puts `NEXT_PUBLIC_` values into the build, so a restart without a build does not change them.
3. Open a desktop page at 1024 px or wider. Move the pointer over the icon and check the URL.

To change the link for every deployment:

1. Open `src/fusion/shell/links.ts`.
2. Change the default after `||` for that link, for example `telegram: process.env.NEXT_PUBLIC_LINK_TELEGRAM || "https://t.me/<group>"`.
3. Change the default in the table above.

A variable always wins over the default. To remove a link, set its default to `""` and leave the variable empty.

## Rules

- Every error page has one primary button. `ErrorView` sets it.
- The error text says that funds are safe. `ErrorView` holds the copy.
- On desktop, Markets, Lend, Portfolio, Settings and Faucet start with page content below the top bar. Their page titles use `sr-only` headings. The shared logged-out gate keeps a visible title on mobile.
- Prices turn grey when the connection is not live. `StatusTicker` and `StatusBar` do it, and `ConnectionSignal` does it for every element with the class `fu-live-grey`. Red and green rows of the order book and the chart keep their colour.
- The live `book` adapter reports the order book and depth as unavailable. Recent trades still come from `GET /api/pairs/{pairAddress}/trades`. Trade shows "Trades" and hides the depth control when the book is unavailable.
- A field with a value that the app cannot save shows a red ring and a line under it ("Enter 0.01 to 50."). The saved value comes back when the field loses focus.
- A dialog or sheet of this unit returns focus to the control that opened it, also for the preset chip in the status bar.
- While a network switch runs, the network sheet ignores Close, Esc, a drag and the rows.
- The top bar shows the active wallet address. The Wallets list shows the names. Rename is in Settings only.
- Log out and the network change have no confirm step. A network change reloads the page.
- The log-out toast comes from `useLogout` in `src/fusion/shell/account.ts`. It has a close icon and no countdown bar on desktop (N-Global-LogoutLanding). The `Toaster` in the shell draws every toast placement (`top-right`, `top-centre`, `bottom-centre`). See "Toast API" in the design system doc.
- The presets dialog has no Save button. `PresetsEditor` saves each valid change at once.
- Presets have no names on the screen. The contract keeps the `name` field, but no screen shows it or edits it. The preset chip shows the slippage, because a name such as "Balanced" looked like a balance.
- Slippage applies to one order. The editor reports the change to the caller and stores nothing.
- Slippage above 5% shows "High slippage" on the overlay surface. The title uses the primary text colour. The detail uses the secondary text colour.
- Inactive preset tabs and slippage chips use the `--hover` fill when the pointer is over them.
- The install dialog has one primary button, "Install". The iOS sheet has none.
- The top bar "Log in" button turns grey while the install dialog is open.

### Surfaces and table headers

The shell uses these tokens from `src/fusion/styles/fusion.css`.

| Token | Value | Use |
|---|---|---|
| `--ground` | `#07070C` | Page and splash background |
| `--panel` | `#101117` | Cards, overlays and table headers on the page |
| `--raised`, `--chip` | `#1E1E26` | Control and field fill |
| `--chip-faint` | `#17171E` | Quiet controls and table headers inside cards |
| `--hover` | `#272730` | Control hover and selected states, or the fill of a control inside a field |
| `--press` | `#30303A` | Hover fill for controls such as "Paste address" inside the Lite receive field |
| `--text-2` | `#9B9DA9` | Secondary text |

- Menus, dialogs and sheets use one `--panel` surface. The account and network sheets leave their list wrappers clear. Filled fields use `--chip`. Focus rings, error rings and selected outlines still mark control states.
- The Pro order ticket uses one card. The Lite swap card uses the same `--chip` fill for "You pay" and "You receive". Empty amount inputs use "0" as their placeholder.
- The shared table header uses a 36 px bar with a 10 px radius. `--fu-table-head` gives it `--panel` on the page and `--chip-faint` inside a card. Sticky cells use the colour behind them. The shared `TableScroll` uses `overscroll-behavior: none`.
- The desktop Trade account card is 180 px high. Its balance rows remain 40 px high. The order book column labels use plain text.

## Open items

- The settings service drops `recommendedFee` and `maxFee` from an update, so the manual fee fields cannot reach the service. No code reads the typed fees yet. The presets editor hides Bribe, Priority, Auto fee, the fee rows and the note "Manual fees are kept on this device. Trades do not use them yet." while `FEE_FIELDS_WIRED` is `false`. The fee rows would show the dash until the gas estimate gives a value.
- The scenario `{"wallet":"loading"}` also holds the session in a wait state, so the shell holds the wallet list itself with the `system` part `hold-wallets`. A wallet mock scenario that delays only the list would replace it.
- The status bar always shows the preset chip. X and Discord have Gwei defaults. Telegram and Docs stay hidden until the owner gives the real addresses. Live mode never points at a generic site.
- The desktop network chip reads "Monad Testnet" on Testnet. The board lists the label as unconfirmed, so the owner has to confirm it. The mobile Testnet chip uses the grey Testnet dot, as desktop does. This departs from N-Global-Testnet-Mobile on purpose.
- The text of the app looks a little lighter than the boards, because `fusion.css` sets `-webkit-font-smoothing: antialiased` and the boards use the browser default. The foundation owns this choice.
- The splash shows for at least 0.25 s and at most 1.2 s. The boards give no time.
- The iOS steps sheet has no stored dismissal for the "Got it" button beyond `pwa-hide-popup-until`, which hides it for 7 days.
- The `PresetsOverlay` on mobile opens `/settings/presets`. The boards have no mobile dialog.

## New terms

- **splash**: the first screen, with the two blobs and the "gwei" wordmark, until the app is ready.
