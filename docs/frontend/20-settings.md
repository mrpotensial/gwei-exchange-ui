# 20. Settings

The settings unit holds the Settings page. The user manages the profile, the active wallet, wallet backup, passkeys, linked accounts, the network and the "Trading presets" there. Desktop shows one page with every section. Mobile shows a list of sections and one screen for each section. The unit owns the dialogs and sheets that Export wallet, Import wallet, Remove passkey and Disconnect open.
Linear ticket: STE-80. The board specs are in `design-v2/docs/09-account.md` (G-Settings and the N-Account boards) and N-Global-LoggedOut-Settings in `design-v2/docs/10-global.md`. The Price alerts section is in `design-v2/docs/06-price-alerts.md`.

## Routes

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/settings` | `src/app/(fusion)/settings/page.tsx` | G-Settings | G-Settings-Mobile |
| `/settings/[section]` | `src/app/(fusion)/settings/[section]/page.tsx` | G-Settings (goes to `/settings#section`) | G-Settings-Mobile |
| `/settings/<unknown>` | `src/app/(fusion)/not-found.tsx` | N-Global-Error (not found) | N-Global-Error (not found) |
| `/settings` with Export open | `src/app/(fusion)/settings/page.tsx` | N-Account-Export | N-Account-Export-Mobile |
| `/settings` with Import open | `src/app/(fusion)/settings/page.tsx` | N-Account-Import | N-Account-Import-Mobile |
| `/settings` with Remove open | `src/app/(fusion)/settings/page.tsx` | N-Account-Passkey-Remove | N-Account-Passkey-Remove-Mobile |
| `/settings` with no session | `src/app/(fusion)/settings/page.tsx` | N-Global-LoggedOut-Settings | None |

The section value is `linked`, `passkeys`, `network`, `wallet`, `presets` or `alerts`. Any other value gives the not found page. The shared `src/app/(fusion)/not-found.tsx` serves it, so the page draws one shell. Below 1024 px the page uses the mobile layout. From 1024 px a section path goes to `/settings#<section>`. The `alerts` section needs the `alerts` service. When the service is off, `/settings/alerts` goes to `/settings` on desktop and on mobile, with no hash.

## Components

| Component | File | What it does |
|---|---|---|
| `SettingsPage` | `src/fusion/sections/settings/index.tsx` | Gates the page with `RequireSession`, picks the layout and mounts the four overlays. Cross-unit export. |
| `SettingsUiProvider`, `useSettingsUi` | `src/fusion/sections/settings/state.tsx` | Hold which overlay is open: Export, Import, Remove passkey or Disconnect. They also hold which inline form is open, the rename row or the Add passkey form. The state is not saved. |
| `DesktopSettings` | `src/fusion/sections/settings/desktop.tsx` | Starts with 3 columns below a screen reader heading. Column 1 holds Profile and Passkeys. It scrolls as a whole when the space runs out. Column 2 holds Linked accounts and Network. If alerts are on, column 2 shows the compact network control above Price alerts. Column 3 holds Trading presets. |
| `PresetsPanel` | `src/fusion/sections/settings/desktop.tsx` | Draws the heading "Trading presets" around `PresetsEditor`. The subtitle reads "The active preset sets the default slippage for each trade." |
| `MobileSettings` | `src/fusion/sections/settings/mobile.tsx` | Draws the section list and the section screens. The back pill reads "Portfolio" on the list and "Settings" on a screen. |
| `ProfileCard` | `src/fusion/sections/settings/wallets.tsx` | Shows the avatar, "Display name", the email, the wallet address or "Active wallet", and the Import and Export buttons. |
| `WalletPicker` | `src/fusion/sections/settings/wallets.tsx` | Shows one radio row for each wallet. It holds "Rename" and the "Wallet name" field. |
| `MobileWalletBody` | `src/fusion/sections/settings/wallets.tsx` | Draws the mobile Wallet screen: the picker, "Import wallet" and "Export wallet". |
| `useWalletState` | `src/fusion/sections/settings/wallets.tsx` | Reads the wallet list, the active wallet and whether the account has more than one wallet. |
| `PasskeysPanel` | `src/fusion/sections/settings/passkeys.tsx` | Shows the count line, the passkey rows, the "Passkey name" form and "Add passkey". On desktop the rows and the form share one scroll region. The panel keeps room for 2 rows and the button. The button or form stays at the bottom of the region. |
| `RemovePasskeyDialog` | `src/fusion/sections/settings/passkeys.tsx` | Shows "Remove passkey?" as an alert dialog on desktop and a sheet on mobile. |
| `LinkedPanel` | `src/fusion/sections/settings/linked.tsx` | Shows the Google, Apple and Email rows with "Connect" or "Disconnect". |
| `DisconnectDialog` | `src/fusion/sections/settings/linked.tsx` | Shows "Disconnect Google?" or the same dialog for Apple or Email. |
| `NetworkPanel` | `src/fusion/sections/settings/network.tsx` | Shows the two network tiles. Desktop stacks them below 1320 px so the name and the mark do not overlap. |
| `NetworkStrip` | `src/fusion/sections/settings/network.tsx` | Shows the compact network control above Price alerts on desktop. The strip has 24 px side inset. |
| `ExportDialog`, `ExportChoicePanel` | `src/fusion/sections/settings/secrets.tsx` | Show the Export wallet steps. On mobile the choice shows on the Wallet screen and the reveal step opens as a sheet. |
| `ImportDialog` | `src/fusion/sections/settings/secrets.tsx` | Shows the Import wallet dialog or sheet with the Turnkey secure frame. The intro ends with "Gwei never asks for a seed phrase or private key outside this secure frame." |
| `ModalFrame`, `ModalHeader`, `ModalTitle`, `ModalBody` | `src/fusion/sections/settings/frame.tsx` | Hold the Radix dialog and the vaul sheet with the board values. Both set `aria-modal`, move focus into the content when they open and give focus back to the button that opened them when they close. |
| `SectionPanel`, `ErrorLine`, `RadioMark`, `CopyChip`, `SecureFrame`, `BusyPill` | `src/fusion/sections/settings/parts.tsx` | Hold the small parts that more than one block uses. `SectionPanel` gives a section its heading and padding. Its background is transparent. |
| Copy and pure helpers | `src/fusion/sections/settings/model.ts` | Hold the board copy, the counts and the wallet name rule. No React. |

### Exports for other units

| Export | Props | Used by |
|---|---|---|
| `SettingsPage` | `{ section?: string }` | The two route files |

The unit uses `PresetsEditor` from `src/fusion/sections/global/presets.tsx` and `AlertsSettingsSection` from `src/fusion/sections/alerts/settings.tsx`. Both take `{ layout }`.

## Data

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Name and email | `auth.getProfile()` | live | Turnkey `user` |
| Linked accounts | `auth.getLinkedMethods()` | live | Turnkey `user.oauthProviders`, the email and the authenticators |
| Connect Google or Apple | `auth.linkProvider()` | live | Turnkey `addOauthProvider` |
| Disconnect | `auth.unlinkMethod()` | live | Turnkey `removeOauthProviders` |
| Passkey list | `passkey.list()` | live | Turnkey `getAuthenticators` with the session |
| Add passkey | `passkey.add()` | live | Turnkey `addPasskey` |
| Remove passkey | `passkey.remove()` | live | Turnkey `removePasskeys` |
| Wallet list and active wallet | `wallet.list()`, `wallet.getActive()` | live | Turnkey `wallets` and the device store |
| Select the active wallet | `wallet.setActive()` | live | The device store |
| Rename a wallet | `wallet.rename()` | live | The device store. Endpoint needed for names across devices |
| Export | `wallet.exportSecret()` | live | Turnkey export into the secure frame |
| Import | `wallet.prepareImport()` | live | Turnkey import from the secure frame |
| Network | `settings.getNetwork()`, `settings.setNetwork()` | live | The device key `gwei-selected-network` |
| Presets | `settings.getPresets()` and the preset methods | live | The device key `fusion:presets` |
| Alerts count | `alerts.summary` | mock | The `alerts` service is `off` in a production build |

The hooks are `useProfile`, `useLinkedMethods`, `useLinkedMethodActions`, `usePasskeys`, `useAddPasskey`, `useRemovePasskey`, `useWallets`, `useSetActiveWallet`, `useRenameWallet`, `useExportSecret`, `usePrepareImport`, `usePresets` and `useNetworkSwitch`. The code never calls a service directly.

## States

Set the data with `localStorage["fusion:data"]` and `localStorage["fusion:scenario"]`. Start from `{"*":"mock"}` and `{"auth":"loggedIn"}`.

| State | How to see it | Board |
|---|---|---|
| Default | Scenario `{"auth":"loggedIn"}` | G-Settings, G-Settings-Mobile |
| Logged out | Scenario `{"auth":"loggedOut"}` | N-Global-LoggedOut-Settings |
| Linked accounts skeleton | Scenario `{"auth":"loggedIn+linkedLoading"}`. It shows 4 skeleton rows. | G-Settings (`loading: true`) |
| Passkeys loading | Scenario `{"passkey":"loading"}`. Add `linkedLoading` to the `auth` scenario for the full `loading: true` board. | G-Settings (`loading: true`) |
| No passkeys | Scenario `{"passkey":"none"}` | G-Settings (`passkeys: []`) |
| Only sign-in method | Scenario `{"auth":"loggedIn+onlyMethod","passkey":"none"}` | G-Settings (`onlyMethod: true`) |
| Private relay email | Scenario `{"auth":"loggedIn+noEmail"}` | G-Settings (`noEmail: true`) |
| Link error | Scenario `{"auth":"loggedIn+linkError"}`, then select "Connect" on Apple | G-Settings (`linkError: true`) |
| Linking | Select "Connect" on Apple. The row shows "Linking" for 1.4 s. | G-Settings (`linking: Apple`) |
| Disconnect dialog | Select "Disconnect" on Google | G-Settings (`unlinkConfirm: Google`) |
| Add passkey form | Select "Add passkey" | G-Settings (`adding: true`) |
| "Waiting for your passkey" | Scenario `{"passkey":"addingWaiting"}`, then add a passkey | G-Settings (`adding: waiting`) |
| Passkey not added | Scenario `{"passkey":"addingCancelled"}`, then add a passkey | G-Settings (`adding: cancelled`) |
| One wallet | Scenario `{"wallet":"one"}` | G-Settings (`wallets: 1`) |
| Imported wallet | Scenario `{"wallet":"imported"}` | G-Settings (`imported: true`) |
| Wallet 2 active | Scenario `{"wallet":"wallet2active"}` | G-Settings (`activeWallet: 1`) |
| Renaming | Select "Rename" on Wallet 2 | G-Settings (`renaming: 1`) |
| Rename error | Save an empty name or the name "Main wallet" | G-Settings (`renameErr`) |
| Two forms | Open the rename row, then select "Add passkey". The rename row closes. | G-Settings (one amber button) |
| Renamed | Scenario `{"wallet":"renamed"}` | G-Settings (`renamed: true`) |
| Export, choose | Select "Export wallet" | N-Account-Export |
| Export, reveal | Select "Continue" in the Export dialog | N-Account-Export (`exportStep: reveal`) |
| Import | Select "Import wallet" | N-Account-Import |
| Import error | Scenario `{"wallet":"importInvalid"}`, then select "Import" | N-Account-Import (`importStep: error`) |
| Remove passkey | Select the delete icon on a passkey | N-Account-Passkey-Remove |
| Removing | Scenario `{"passkey":"removing"}`, then select "Remove" | N-Account-Passkey-Remove (`removing: true`) |
| Mobile screens | Open `/settings/linked`, `/settings/passkeys`, `/settings/network`, `/settings/wallet`, `/settings/presets` or `/settings/alerts` | G-Settings-Mobile (`screen`) |
| Price alerts on | Mode `{"alerts":"mock"}` | N-Alerts-List, N-Alerts-List-Mobile |

The mock secure frame shows the text "Turnkey secure frame: shown here" or "Turnkey secure frame: paste here". The live frame is an iframe from Turnkey.

## Backend integration

1. Set `passkeyConfig.rpId` to the registrable domain in production. A passkey made on one host name does not work on another. See 05-turnkey.md.
2. Build `PUT /api/user/wallets/{address}/name` and a read for the names. Change `rename` and `list` in `src/fusion/data/live/wallet.ts` to use them. The names then follow the account across devices.
3. Build `GET` and `POST /api/user/settings/presets` with a check of the Turnkey session token. Change `src/fusion/data/live/settings.ts` to sync the presets. Do not call the old routes: they take an address with no check.
4. Design the "Connect" step for Email. Add a board, then call `auth.linkEmail()` from `LinkedPanel`.
5. Keep the `alerts` service `off` until the alerts backend exists. The section and the row for Price alerts then stay hidden.

## Rules

- The page needs a session. `RequireSession` shows the gate "Log in to change your settings" when the user has no session. The gate uses a card on desktop and a visible title on mobile. The description starts with "Login methods".
- The user cannot disconnect or remove the last sign-in method. `methodCount` in `model.ts` counts Google, Apple, Email and passkeys. The button is off when the count is 1. The row shows "Only sign-in method".
- The delete icon on a passkey turns off when the account has only 1 passkey. It keeps its place and its title reads "You need at least one passkey".
- Linked accounts show Google, Apple and Email only. The code does not link Facebook or Discord.
- Rename shows only in Settings. A name has 1 to 24 characters and no other wallet has it. The Main wallet has no "Rename" button. Rename does not change the active wallet.
- The top bar shows the address of the active wallet. Every wallet list shows the names.
- The secret shows only in the Turnkey secure frame. The code never puts a seed phrase or a private key in React state, in a toast or in a log.
- The private key export uses the address of the active wallet, not a key id.
- One amber primary button in each view. "Remove" and "Disconnect" are white. Errors use red.
- A network switch writes the device store and reloads the page.
- Dialogs trap focus. Radix and vaul set the title. vaul turns its own open focus off, so `ModalFrame` focuses the sheet itself, which starts the trap. When the user closes it, focus goes back to the opener. A sheet has a close button of 44 px.
- The mobile list and section screens scroll below the back pill. The scroll area reserves `TABBAR_SPACE + 10` px below the content.

### Layout and surfaces

- Profile and the section groups have transparent backgrounds. Linked account rows, passkey rows, alert rows and inactive wallet rows use `--panel` (`#101117`). The active wallet row uses `--hover` (`#272730`).
- The mobile section list has a visible "Settings" title. Each link is a 64 px card with a `--panel` fill. On hover it uses `--chip` (`#1E1E26`).
- The top bar marks the Settings icon active on Settings routes. The mobile tab bar marks Portfolio active on those routes.
- The network tiles use `--panel` for the inactive tile and `--hover` for the active tile. The compact network control uses `--chip`. Its inactive option changes only its text colour on hover.
- The dialogs and sheets use `--panel`. The secure frame wrapper uses `--chip` without a dashed border. The wallet name and passkey name fields use `--chip`.

## Open items

- "Connect" on Email shows a toast that says the Email option is unavailable. No board draws the code step.
- The Auto fee switch of Preset 1 is on in the fixture. The G-Settings board shows it off, but the G-Presets board shows it on. While `FEE_FIELDS_WIRED` is `false`, the editor hides the Auto fee block, so the difference does not show.
- The error line of Import shows red. The N-Account-Import board draws it in a light neutral colour. The product rule gives errors the red colour, so the code keeps red.
- At 1440 x 900 the "Add passkey" button is 48 px high, as the board source says. The board image squeezes it to 40 px, so its list pane is 8 px taller than the built one.
- At 1280 x 800 with 2 or more wallets the Passkeys section keeps its minimum height, so column 1 scrolls to the "Add passkey" button. The list has room for 2 rows.

## New terms

- **section screen**: one mobile screen of Settings, at `/settings/[section]`.
- **secure frame**: the Turnkey iframe that shows or takes a seed phrase or a private key.
