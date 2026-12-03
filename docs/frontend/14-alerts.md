# 14. Alerts

The alerts unit holds the price alert panel, the alert list and the alert toasts. The chart bell on Trade opens the panel. Settings shows the list. The shell mounts the toasts once, so a fired alert shows on every page. Price alerts have no backend yet, so the service is `mock` in development and `off` in a production build. When the service is `off`, every alert surface hides.
Linear ticket: STE-80. The board specs are in `design-v2/docs/06-price-alerts.md`. The unit owns no page route.

## Routes

The unit owns no route. Other pages mount its components.

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/trade/[base]` (chart bell and panel; desktop `ChartCard`, mobile `ChartCardMobile`) | `src/fusion/sections/trade/chart/ChartCard.tsx` | N-Alerts-Create, N-Alerts-Permission | N-Alerts-Create-Mobile, N-Alerts-Permission-Mobile |
| `/settings` (Price alerts section) | `src/fusion/sections/settings/desktop.tsx` | N-Alerts-List | None |
| `/settings/alerts` (Price alerts screen) | `src/fusion/sections/settings/mobile.tsx` | None | N-Alerts-List-Mobile |
| Every route (alert toasts) | `src/fusion/shell/FusionShell.tsx` | N-Alerts-Fired | N-Alerts-Fired-Mobile |

On desktop, `/settings/alerts` goes to `/settings#alerts`. With the service `off`, the section and the mobile row hide. The section route then goes to `/settings` on both layouts.

## Components

| Component | File | What it does |
|---|---|---|
| `AlertBell` | `src/fusion/sections/alerts/bell.tsx` | Shows the chart bell. On desktop it opens the panel in a 360 px popover. On mobile it opens the panel in a sheet. Returns `null` when the service is `off`. |
| `AlertHeader` | `src/fusion/sections/alerts/panel.tsx` | Shows the title, the line "WMON / USDC · now 0.034336" and the close button. |
| `AlertForm` | `src/fusion/sections/alerts/panel.tsx` | Shows the notification block, the condition control, the price field, the chips, the error line, the note and "Create alert". |
| `AlertsSettingsSection` | `src/fusion/sections/alerts/settings.tsx` | The "Price alerts" section for Settings. Takes `layout`. Returns `null` when the service is `off`. |
| `AlertsListPanel` | `src/fusion/sections/alerts/list.tsx` | Shows the summary line, one row for each alert, the Empty state, the Loading state and the Error state. Removes an alert with no confirm step. |
| `AlertEventToasts` | `src/fusion/sections/alerts/toasts.tsx` | Mount once in the shell. Listens for a fired alert and wires Undo. |
| `useAlertToastRestore` | `src/fusion/sections/alerts/toast-view.tsx` | Gives the toast store the restore call, so "Undo" brings the alert back. |
| `alertToasts` | `src/fusion/sections/alerts/toast-store.ts` | Holds the toast calls: `set`, `removed`, `failed`, `fired` and `dismiss`. Each one raises a kit toast with the id `alert-toast`, so one alert toast shows at a time. |
| `AlertsPanel` | `src/fusion/sections/alerts/index.tsx` | Shows the same list panel as Settings. No page uses it today. |
| `model.ts` | `src/fusion/sections/alerts/model.ts` | Holds all copy, the price rules and the text builders. Has no React code. |
| `glyphs.tsx` | `src/fusion/sections/alerts/glyphs.tsx` | Holds the four icons that only these boards draw. |

### Props

| Component | Props |
|---|---|
| `AlertBell` | `pair: PairRef`. |
| `AlertsSettingsSection` | `layout: "desktop" or "mobile"`. |
| `AlertsPanel` | `layout?` (default `"desktop"`). |
| `AlertForm`, `AlertHeader` | `pair`, `layout`. The form also takes `onCreated`. The header also takes `titleId` and `onClose`. |

## Data

The service is `alerts`. Alerts belong to the account (the main wallet address), not to the active wallet. The price unit is the quote token of the pair. The chart toggle MON or USD does not change it.

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Alert list and summary | `alerts.list()` through `useAlerts()` | mock | Endpoint needed: `GET /api/alerts` |
| Create | `alerts.create()` through `useCreateAlert()` | mock | Endpoint needed: `POST /api/alerts`. The panel passes the price on screen as `now`. The mock checks the side against it. The live adapter ignores it. |
| Remove | `alerts.remove()` through `useRemoveAlert()` | mock | Endpoint needed: `DELETE /api/alerts/{id}` |
| Undo | `alerts.restore()` through `useRestoreAlert()` | mock | Endpoint needed: `POST /api/alerts/{id}/restore` |
| Notification state | `alerts.getPermission()` through `useAlertPermission()` | mock | The browser: `Notification.permission` |
| Turn on notifications | `alerts.enablePush()` through `useEnablePush()` | mock | `Notification.requestPermission()`, the service worker, `POST /api/web-push/subscribe` |
| Fired alert | `alerts.subscribeFired()` through `useAlertEvents()` | mock | `postMessage` from `public/sw.js` |
| Current price | `market.getPair()` through `usePairStats()` and `usePairStream()` | live | The pair stream of the Trade page |
| Quote token name and logo | `market.getPair()` | live | The same pair stats |
| Token logo in a row | `market.getToken()` through `useToken()` | live | The market service |

The live adapter in `src/fusion/data/live/alerts.ts` already reads the browser permission and registers the push subscription with the one worker file `public/sw.js`. The file `public/notification-sw.js` only imports `/sw.js`, for subscriptions that registered the old name. It calls the planned routes. If a route does not exist, `list()` returns an empty list and a write rejects with `unavailable`.

For a new mock alert, the pair label uses a short address if the base token has no known symbol.

## States

Use `localStorage["fusion:data"]` = `{"*":"mock"}` and `localStorage["fusion:scenario"]` = `{"auth":"loggedIn","alerts":"<scenario>"}`. Combine a list scenario and a permission scenario with a plus sign, for example `empty+denied`. Without a permission part the permission is "default".

| State | How to see it | Board |
|---|---|---|
| Create, `view: default` | Scenario `granted`. Open `/trade/WMON`. Select the bell. | N-Alerts-Create |
| Create, `view: below` | Select "Below". The price changes to 0.032619. | N-Alerts-Create |
| Create, `view: invalid` | Type 0.034000 with "Above" on. Type 0.034600 with "Below" on. | N-Alerts-Create |
| Create, `view: limit` | Scenario `limit+granted`. | N-Alerts-Create |
| Create, `view: created` | Select "Create alert". The panel closes and the toast "Alert set" shows. | N-Alerts-Create |
| Create, `view: closed` | Select the close button or the bell again. The Escape key also closes the panel. | N-Alerts-Create |
| Permission, `perm: ask` | Scenario `ask`, or no permission part. | N-Alerts-Permission |
| Permission, `perm: denied` | Scenario `denied`. | N-Alerts-Permission |
| Permission, `perm: granted` | Scenario `granted`. | N-Alerts-Permission |
| Install block | Scenario `needs-install`. Use a window below 1024 px wide. | N-Alerts-Permission-Mobile |
| Fired toast, `view: inapp` | Scenario `fired+granted`. The toast shows 3 seconds after the page loads. | N-Alerts-Fired, N-Alerts-Fired-Mobile |
| Fired, `view: macos` and `view: lock` | Not built in the app. The system draws the banner from `public/sw.js`. The in-app toast is the only in-app state. See "Open items". | N-Alerts-Fired |
| List, `alerts: list` | Scenario `default`. Open `/settings`, or `/settings/alerts` on mobile. | N-Alerts-List |
| List, `alerts: removed` | Select the remove button of a row. The toast "Alert removed" shows. | N-Alerts-List |
| List, `alerts: empty` | Scenario `empty`. | N-Alerts-List |
| Loading | Scenario `loading`. The list shows three grey rows. | None |
| Error | Scenario `error`. Wait for the query retries. The list shows an error card with "Try again". | None |
| Logged out | Scenario `{"auth":"loggedOut"}`. The bell opens the login with the reason `alert`. | None |
| Service off | `localStorage["fusion:data"]` = `{"*":"mock","alerts":"off"}`. No bell, no section, no toast. | None |

The boards use the state key `amode` on desktop and `mode` on mobile. The code uses one name: `condition`.

## Backend integration

1. Build the alert store. Each alert has an id, the account, the pair, the condition, the price, the status, `createdAt`, `triggeredAt` and `firedPrice`. The shape is `priceAlertSchema` in `src/fusion/data/contracts/alerts.ts`.
2. Build `GET /api/alerts`. It returns `{ success: true, data: PriceAlert[] }` for the account. The session must be a verified Turnkey session.
3. Build `POST /api/alerts` with `{ pair, condition, price }`. Check the side of the price against the latest server price. Check the limit of 20 alerts, active and triggered together. Return 422 with the code `alert_wrong_side` and the detail `{ now }`, or with the code `alert_limit`.
4. Build `DELETE /api/alerts/{id}` as a soft delete and `POST /api/alerts/{id}/restore`. Delete a removed alert for good after the 5 second Undo window.
5. Build the price worker. It runs as a long process, because a Vercel function cannot hold the price stream. It compares the stream with the active alerts. It sets the status to triggered with one atomic update, so an alert fires once.
6. Send a Web Push message for each fired alert. The title is "WMON is above 0.036053 USDC". The body is "Now 0.036110. Tap to trade." The `url` opens the pair. The payload must carry the `alert` and the `price`, so `public/sw.js` can post `fusion:alert-fired` to the open window.
7. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. The key must be public: the browser reads it. Without it, `enablePush()` rejects with `unavailable` before it asks for permission.
8. Add auth and a rate limit to `/api/web-push/send`, or remove the route. Today it sends to every subscriber when the request has no `walletAddress`.
9. Set `NEXT_PUBLIC_FUSION_DATA="alerts=live"` for the build. The live adapter needs no code change when the routes match step 2 to step 4.

## Rules

- One amber button in the panel. "Create alert" is amber. While the permission is "default", "Turn on notifications" is amber and "Create alert" is grey. `AlertForm` sets the variant.
- "Above" and "Below" use neutral arrows, not green and red. Red shows only for an error: the red ring and the line with the triangle icon. `AlertForm` enforces it.
- The desktop popover and mobile sheet use `--panel` (`#101117`). The notification text and install steps sit directly on that surface.
- The price field uses `--chip` (`#1E1E26`). Its quote symbol and logo sit directly on the field. The empty input shows "0". A price on the wrong side replaces the focus ring with a red outline.
- A price on the wrong side shows the red ring and the line "Pick a price above 0.034336." or "Pick a price below 0.034336.". "Create alert" stays grey and does nothing. `priceIssue()` in `model.ts` decides it.
- At 20 alerts the line "You have 20 alerts. Remove one to add another." shows. The count includes triggered alerts until the user removes them. The server must check the same rule.
- The default price and the chips are 5%, 10% and 25% from the current price. The price shows 6 decimals. A price below 0.0001 keeps 4 significant digits, so the value does not round to zero. `priceDecimals()` sets the number of decimals.
- The price field takes at most the price decimals of the current price and at most 10 integer digits. The side check runs on the price as the server stores it, so the field and the server agree. The distance label hides above 9999 percent.
- The line "Alerts fire once, then turn off." always shows.
- Remove has no confirm step. The toast "Alert removed" has "Undo" for 5 seconds. `useAlertToastRestore` gives the toast "Undo" the call to `alerts.restore()`.
- A failed remove or Undo shows an error toast with the triangle icon. The title names the failed action and ends with "Try again.".
- A triggered alert shows in grey. No row uses red or green.
- Settings puts "Price alerts" below the Network switch on desktop. On mobile the "Price alerts" link is a card that opens its section screen.
- The list has a clear background. Each alert row, skeleton row, Empty state and Error state uses its own `--panel` card. Alert rows and skeleton rows are at least 64 px high on desktop and 76 px on mobile.
- With no session, the bell opens the login with the reason `alert`. Alerts need an account.
- The in-app toast and the system notification use the same text. A fired alert stays on screen until the user selects "Trade" or the dismiss button.
- The panel closes with the close button, the Escape key and a select outside the popover. The sheet closes with the close button, a drag and the dimmed area.
- Every control has a name. Touch targets on mobile are 44 px.

## Open items

- The alerts backend does not exist. See "Backend integration".
- The macOS banner and the iPhone lock screen of N-Alerts-Fired are system views. The service worker `public/sw.js` shows them. This unit does not draw them.
- A fired push shows the system notification and the in-app toast together while Gwei is open. The board rule is the toast only. `public/sw.js` must skip `showNotification` when it finds a visible window and posts `fusion:alert-fired`. That file belongs to the global unit, so the request is open.
- In development with a real login, the list shows the three mock alerts with no "Example data" chip, because the service is `mock` there. A production build has the service `off`, so nothing fake ships. The boards draw no chip.
- The alert toasts share the shell stack with the trade, swap and lend toasts. A new alert toast replaces the old one. On Trade Pro the stack sits at right 436, so a fired alert does not cover the ticket. N-Alerts-Fired draws it at right 16.
- The alert toasts are kit toasts. The bell is the `icon` option, the link row is `layout: "stacked"` and "Alert removed" is `layout: "compact"`. The close icon is 32 px with a 16 px glyph on desktop. The boards draw 28 px with an 18 px glyph.
- The desktop text says "Tap to trade." The owner has not confirmed the word for desktop. The code keeps the board text.
- The mobile sheet has two states that the boards do not draw. One is an installed iPhone app that has not asked for permission yet. The other is a browser with no Notification API. The code reuses the desktop logic. The permission "default" shows "Turn on notifications". The permission "unsupported" shows no block.
- The errors for the list, alert creation and notification permission have no board. The list error has a "Try again" button.
- The list shows the price as the server stored it. The board rows for APR and CHOG show 4 decimals and the panel shows 6.
- The list shows times in the time zone of the device. The mock data uses UTC, so the board times show on a device set to UTC.
- A desktop row shows the status in a right column from 1300 px. Below 1300 px the status stacks under the condition, as on mobile, so the text never overlaps. The classes are `min-[1300px]:flex` and `min-[1300px]:hidden`.
- The "Created" word in a desktop row hides below 1400 px. The class is `min-[1400px]:inline`. The project `2xl` screen starts at 1536 px.
- The rows for APR and CHOG show initials, because the mock token fixtures have no logo for them. The row uses the logo when the token has one.
- The list sorts by `createdAt`, newest first, so Undo returns a row to its place.
- The alert fires on the price of the pair, not of the MON or USD chart toggle. Alerts on Testnet are not defined.

## New terms

- **alert panel**: the form that creates a price alert. It shows in a popover on desktop and in a sheet on mobile.
- **system notification**: a message from macOS or iOS outside the browser.
