# 02. Design system

The Fusion design system is the kit that every v2 screen uses. It has tokens, two fonts, Tailwind keys, number formats and the primitive components. All code lives in `src/fusion/`. One development route shows every primitive in every state. Version 1 pages do not load any of it.

## Routes
| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/dev/kit` | `src/app/(fusion)/dev/kit/page.tsx` | Development page. It has no board. | Development page. It has no board. |

The route returns 404 in a production build. The gallery code is `src/fusion/ui/kit-gallery.tsx`. The barrel does not export it.

The kit draws on F-Trade, F-Swap-Mobile, F-Markets, F-Markets-Mobile, L2-Lend-Detail, G-Settings, N-Order-Toasts-Errors, N-Order-Toasts-Mobile, N-Global-AccountMenu and N-Global-AccountSheet-Mobile. The current token values are in `src/fusion/styles/fusion.css`.

## Setup
1. Mount `FusionFrame` in the (fusion) layout. It imports `src/fusion/styles/fusion.css`.
2. Let `FusionFrame` set `fusion-root` and `fusionFontClass` on its root element.
3. Mount `Toaster` once in the shell. Pass the desktop position for the page.
4. Import every primitive from `@/fusion/ui`.
5. Use the `fu-` Tailwind keys, for example `bg-fu-panel text-fu-14 rounded-fu-panel`.

Radix portals put dialogs, popovers, menus and tooltips outside `fusion-root`. Each portaled surface adds `layerClass`, which carries the tokens and the font variables. Add `layerClass` to any new portaled surface.

## Tokens
All tokens are CSS custom properties. They live on `.fusion-root` and `.fusion-layer`, so version 1 is not affected. The base styles also set the font, tabular numbers, thin scrollbars, the selection colour and the focus ring.

| Group | CSS variables | Tailwind keys |
|---|---|---|
| Surfaces | `--ground`, `--panel`, `--raised`, `--hover`, `--press`, `--chip`, `--chip-faint` | `fu-ground`, `fu-panel`, `fu-raised`, `fu-hover`, `fu-press`, `fu-chip`, `fu-chip-faint` |
| Lines | `--line`, `--line-2`, `--line-strong`, `--outline`, `--grid`, `--guide`, `--guide-soft` | `fu-line`, `fu-line-2`, `fu-line-strong`, `fu-outline`, `fu-grid`, `fu-guide`, `fu-guide-soft` |
| Text | `--text`, `--text-2`, `--ink` | `fu-text`, `fu-text-2`, `fu-ink` |
| Brand | `--amber`, `--amber-hover` | `fu-amber`, `fu-amber-hover` |
| Direction | `--up`, `--down`, `--flat` and the `-fill`, `-area`, `-bar` variants | `fu-up`, `fu-down`, `fu-flat` and the same variants |
| Health factor | `--hf-none`, `--hf-safe`, `--hf-caution`, `--hf-risk` | `fu-hf-none`, `fu-hf-safe`, `fu-hf-caution`, `fu-hf-risk` |
| Bars | `--bar-1`, `--bar-2`, `--bar-3`, `--series-2`, `--radio-ring` | `fu-bar-1`, `fu-bar-2`, `fu-bar-3`, `fu-series-2`, `fu-radio-ring` |
| Radii | `--r-panel` 20, `--r-block` 14, `--r-row` 12, `--r-sm` 8, `--r-xs` 6, `--r-input` 10 | `rounded-fu-panel`, `rounded-fu-block`, `rounded-fu-row`, `rounded-fu-sm`, `rounded-fu-xs`, `rounded-fu-input`, `rounded-fu-pill`, `rounded-fu-round` |
| Shadows | `--shadow-toast`, `--shadow-menu`, `--shadow-pop`, `--shadow-dialog` | `shadow-fu-toast`, `shadow-fu-menu`, `shadow-fu-pop`, `shadow-fu-dialog` |
| Type | `--font-ui`, `--font-mono` | `font-fu-sans`, `font-fu-mono`, `text-fu-11` to `text-fu-52` |
| Layers | None | `z-fu-content`, `z-fu-sticky`, `z-fu-scrim`, `z-fu-sheet`, `z-fu-toast`, `z-fu-top`, `z-fu-top-2`, `z-fu-float` |

The type scale keys are 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 28, 36, 44 and 52. Each key sets the size and the line height. The keys from 18 up also set the letter spacing.

`src/fusion/styles/fonts.ts` loads Figtree (weights 400, 500, 600, 700 and 800) and JetBrains Mono (400 and 500) with `next/font/google`. It exports `fusionFontClass`. JetBrains Mono is for the order book, recent trades and addresses only.

`src/fusion/lib/cn.ts` joins class names with `tailwind-merge`. The merger knows the `fu-` font sizes and shadows. Without it, `text-fu-13` and `text-fu-text` would remove each other.

### Surfaces and borders

| Token | Value | Use |
|---|---|---|
| `--ground` | `#07070C` | Page surface |
| `--panel` | `#101117` | Card or overlay surface |
| `--raised` | `#1E1E26` | Same colour as `--chip` |
| `--chip` | `#1E1E26` | Standard control fill, amount well, chart readout or tooltip |
| `--chip-faint` | `#17171E` | Quiet control or table header bar inside a card |
| `--hover` | `#272730` | Standard control hover or the base fill of a control inside a field |
| `--press` | `#30303A` | Hover or active fill for a control inside a field |
| `--text-2` | `#9B9DA9` | Secondary text |

Use one card level. Put lists on the page or inside one card. Use a fill for controls inside a card. Use borders for dividers. Keep the focus, error and selected outlines. Use the regular skeleton on `--hover` inside a field with the chip fill.

`Panel` and `Card` are borderless and share the `--panel` fill. Unselected tabs and segments change only their text colour on hover. Dialogs, sheets and popovers use the card fill.

## Glass
The mobile tab bar uses `.fu-pill-bar`. Its fill is `rgba(8, 8, 14, 0.24)`. The blur is 24px and the saturation is 160%. It has a 1px white border at 10% opacity and a shadow. The bar uses solid `#15151f` when the browser lacks blur support or the user sets reduced transparency. The tab bar keeps these fixed values. It does not use the surface tokens.

The gallery shows these earlier glass utilities.

| Class | What it does |
|---|---|
| `fu-glass-bar` | The regular glass: blur 14, saturate 190%, brightness 0.78, a rim and a top highlight. |
| `fu-scroll-edge` | A 96px strip that softens and dims the content under the bar. |
| `fu-fade-bottom` | A 110px fade under the content, above the bar. |

The gallery bar uses solid `--chip` for reduced transparency, higher contrast or a browser with no `backdrop-filter`. Higher contrast also adds a white inset ring. Reduced motion removes the 0.94 scale effect from the gallery bar.

## Components
Import every component from `src/fusion/ui/index.ts`.

| Component | File | What it does |
|---|---|---|
| `Button` | `button.tsx` | Variants primary, secondary, ghost, pill, light, brand, danger-text and icon. Sizes xs to 3xl and `cta`. Props `loading`, `disabled`, `fullWidth`, `asChild`. |
| `IconButton` | `button.tsx` | Circle button of 24 to 56px. It needs an `aria-label`. Tones ghost, chip, solid, raised and amber. |
| `TextLink`, `LinkButton` | `button.tsx` | Underlined text link and a button that looks like one. |
| `Spinner` | `spinner.tsx` | 2px ring, 0.8s turn. It stops with reduced motion. |
| `Chip` | `chip.tsx` | Variants `info`, `outline` and `solid`. The compact `outline` variant uses the chip fill. With `asChild` the chip can be a button or link. |
| `Badge` | `chip.tsx` | The "Verified", "Known" and "Unknown" label, and the filter count badge. |
| `ChangeBadge`, `ChangeText` | `chip.tsx` | Tinted 24h change badge and plain coloured change text. Up, down, flat and no data. |
| `Segmented` | `segmented.tsx` | Segmented control in sizes sm, md, mobile and mobile-sm. A `tone` colours the Buy and Sell tabs. Use mobile (44px, no inset) for a control that switches a page or mode, such as Lite / Pro. Use mobile-sm (40px, 4px inset, 14px text) for a toggle in a form, card or sheet, such as Buy / Sell. Each mobile-sm item accepts a touch across 44px. |
| `Tabs` | `tabs.tsx` | Pill tabs of 32, 36, 40 and 44px, and an underline variant. Arrow keys move between tabs. |
| `Switch` | `switch.tsx` | 44 by 28 switch with busy and locked states. |
| `RadioGroup`, `Radio`, `RadioTile`, `Checkbox` | `radio.tsx` | Radio tiles, bare radios and a checkbox. |
| `Panel`, `Card`, `Well` | `surface.tsx` | Panel with 20px radius, card with 14px radius and amount well with the chip fill. |
| `Divider`, `Kbd`, `DetailsList`, `DetailRow` | `surface.tsx` | Hairline, key hint and the label and value rows of the quote details. |
| `Input`, `SearchField` | `input.tsx` | Text field with label, hint and error. Search pill with a key hint. |
| `AmountField`, `AmountOutput` | `amount-field.tsx` | Amount well with decimal input, balance line, token chip slot and shortcut chips. The receive well. |
| `TokenIcon`, `PairIcon`, `TokenChip`, `Avatar` | `token.tsx` | Token logo with a monogram fallback, pair icon, token chooser pill and an avatar. |
| `PriceText`, `DimNumber`, `Spark` | `price.tsx` | Price with subscript zeros and a dimmed tail, a dimmed number and the sparkline. |
| `TableScroll`, `THead`, `Th`, `Tr`, `Td`, `TableFooter` | `table.tsx` | Grid based table parts with a sticky header, sort buttons and link rows. |
| `Dialog` | `dialog.tsx` | Desktop dialog. Width, placement and tone are props. |
| `Sheet` | `sheet.tsx` | Mobile bottom sheet with a grabber. It uses vaul. |
| `ResponsiveModal` | `modal.tsx` | A dialog from 1024px and a sheet below. |
| `Popover`, `Tooltip`, `Menu` | `popover.tsx`, `tooltip.tsx`, `menu.tsx` | Radix popover, tooltip and dropdown menu with wallet rows. |
| `Skeleton`, `SkeletonRow`, `SkeletonGroup` | `skeleton.tsx` | Blocks that hold the place of a value. `Skeleton` uses `--hover` by default and `--chip` with `faint`. |
| `EmptyState`, `ErrorState`, `StatusLine` | `states.tsx` | Empty states, error states and the one line status. |
| `HealthFactor`, `HealthBar` | `health-factor.tsx` | Health factor in the variants stat, row, meter and inline. |
| `ProgressBlock` | `progress-block.tsx` | The step list that replaces the primary button while an order submits. |
| `Toaster`, `ToastView`, `toast` | `toast.tsx`, `toast-store.ts` | Toast visuals, the store and the host component. |
| `CopyButton`, `QRCode` | `copy-button.tsx`, `qr.tsx` | Copy with a "Copied" tooltip. QR code on a light tile. |
| Icons, `GweiMark` | `icons.tsx` | The icons from the boards. Each one takes `size` and uses `currentColor`. |

### Table header bar

`THead` puts the column names in a sticky bar with a height of 36px and a radius of 10px. `--fu-table-head` uses `--panel` on the page and `--chip-faint` inside a card. The Markets Token column and right edge use this fill in the header. Sticky data cells use the surface behind them.

`TableScroll` uses `overscroll-behavior: none`. The Lend sort buttons fill the 36px header bar and centre the labels vertically. Desktop Markets rows are 56px high. Desktop Lend rows are 72px high. The Trade order book keeps plain text column labels.

### Trade, Lend and Settings

Desktop Trade puts each pair stat in its own card. The desktop account card is 180px high and has space for 2 rows of 40px. The Pro ticket uses one card with chip fills for its fields. The Lite swap card uses the same chip fill for "You pay" and "You receive". Empty Trade amount inputs and the Pro limit rate input show "0". The Lite output shows "0.00" before it has a value.

The Trade header shows the low and high in quote token units. It adds "$" for dollar quotes. Other quotes use numbers without a prefix. The TradingView chart sets `paneProperties.topMargin` to 16. This gives the top price label space.

The "Market rates" card on mobile Lend detail uses 16px of padding. The historical rate chart keeps its lower bound at 0 or above. Its rate scale spans at least 1 percentage point.

In Settings, section containers have a transparent fill. Items such as linked accounts and passkeys use individual cards. Each link on the mobile Settings list uses its own card.

## Toast API
The store lives outside React. Any code can call it.

| Call | Result |
|---|---|
| `toast.progress({ title, line })` | Shows a progress toast. It returns an id. |
| `toast.success({ title, line, actions })` | Shows a success toast. It closes after 5 seconds. The timer waits while the pointer or the keyboard focus is on the toast. |
| `toast.error({ title, line, actions })` | Shows an error toast. It stays until the user closes it. |
| `toast.update(id, patch)` | Changes a toast. Set `kind` to move a progress toast to success or error. |
| `toast.dismiss(id)` | Closes one toast. Without an id it closes all toasts. |
| `toast.pause(id)`, `toast.resume(id)` | Stop the close timer of one toast, and start it again with the time that remains. `Toaster` calls them on pointer enter and leave (mouse and pen) and on focus in and out. A touch does not pause. Call them only for a custom host. |

Every option below is optional. A call without them draws the standard toast.

| Option | Values | Result |
|---|---|---|
| `layout` | `inline` (default), `stacked`, `compact`, `pill` | The desktop shape. `inline` is one row, 448 x 64. `stacked` puts the actions on their own row under the text, indented 40 px (N-Account-Welcome). `compact` is a title and one button (N-Alerts-List "Alert removed"). `pill` is the faucet success pill (G-Faucet). |
| `mobileActions` | `below` (default), `aside` | Mobile only. `aside` puts the actions in the row before the close button (N-Account-Welcome-Mobile). |
| `placement` | `top-right` (default), `top-centre`, `bottom-centre` | The desktop spot. `top-centre` is 360 px wide and centred, 72 px from the top (N-Limit-Filled-Markets). `bottom-centre` sits 56 px above the bottom edge, over the status bar (G-Faucet). Below 1024px every placement shows at the top. |
| `detail` | text | A third text part. On a stacked toast it sits at the end of the action row. `detailMono` sets it in the mono font (the short hash of T-QuickBuy). |
| `countdown` | `false` | Hides the countdown bar of a desktop success toast. |
| `dismissible` | `true` | Shows the close icon on a desktop success toast. |
| `lines` | `1`, `2` (default), `3` | Lines of the reason on desktop before it is cut (T-QuickBuy failed). Mobile always wraps. |
| `icon` | `(size, strokeWidth) => node` | Replaces the check or cross glyph (the bell of an alert). |

Each placement keeps at most 2 toasts. The newest shows on top and the older one shows behind it, 8 px lower and inset 8 px on each side. `Toaster` takes `desktopPosition` for `top-right`. Trade Pro uses `{ top: 68, right: 436 }`. Trade Lite uses `{ top: 76, right: 16 }`. Below 1024px all toasts share one stack at the top of the screen with 16px gutters. On mobile, swipe up closes the newest toast.

An action with an `href` that starts with `/` goes through the router. A link on mobile keeps a 44 px target and takes 28 px of height. A success toast with one link is 98 px tall (N-Order-Toasts-Limit).

## Format helpers
`src/fusion/lib/format.ts` has pure functions. They parse decimal strings with BigInt, so no float error reaches the screen. A value with no data gives the glyph U+2013. A negative value uses U+2212.

| Function | Example input | Example output |
|---|---|---|
| `formatAmount` | `"2480"` with `minDecimals: 2` | `"2,480.00"` |
| `formatFixed` | `"100"`, 2 | `"100.00"` |
| `formatUsd` | `"85.15"` | `"$85.15"` |
| `formatPct` | `-2.82` | `"−2.82%"` |
| `formatCompact` | `3110000` | `"$3.11M"` |
| `formatPrice` | `"0.000015"` | Parts for `"$0.0₄15"` |
| `formatTime` | A `Date` | `"14:32:08"` |
| `shortAddress` | A 42 character address | `"0x7c1e…a94b"` |
| `sanitizeAmountInput` | `"1,000.50"` | `"1000.50"` |

`formatPrice` returns the parts `prefix`, `head` and `tail`. `PriceText` dims the tail. The subscript rule comes from `src/utils/numberFormat.ts`. The port removes the zeros at the end and uses 2 significant digits below $0.01.

`src/fusion/lib/hf.ts` gives the health factor tier. `hfTier` returns the tier, the label and the colour variable. Below 1.00 the tier is liquidatable before the code rounds, and `formatHf` floors the text, so 0.996 reads 0.99. Above 100 `formatHf` returns ">100". `liquidationDropText` returns "Collateral can fall about X% before liquidation" for a health factor of 1.00 or more with debt.

| Value | Label | Colour |
|---|---|---|
| null or Infinity | "No debt" | White |
| 2.00 and up | "Safe" | Green |
| 1.20 to 1.99 | "Caution" | Yellow `#FFD60A` |
| 1.00 to 1.19 | "At risk" | Red |
| Below 1.00 | "Can be liquidated" | Red |

`src/fusion/lib/time.ts` has `timeAgo` and the `useNow` hook. `src/fusion/lib/useIsDesktop.ts` returns true from 1024px. Use CSS for layout. Use the hook only for the TradingView chart and for toasts.

## Data
None. The kit has no service and no data source.

## States
| State | How to see it | Board |
|---|---|---|
| Every primitive | Open `/dev/kit` at 1440 by 900 | F-Trade |
| Mobile variants | Open `/dev/kit` at 390 by 844 | F-Swap-Mobile |
| Toast stack | Select "Stack of 2" in the Toasts section | N-Order-Toasts-Mobile |
| Reduced transparency | Emulate `prefers-reduced-transparency` on a mobile Fusion page | F-Swap-Mobile |
| Focus ring | Select Tab on `/dev/kit` | F-Trade |

## Backend integration
None. The kit makes no network call.

## Rules
1. One amber primary button in a view. `Button` does not enforce it. The screen code must keep it.
2. Red and green show price direction. The error toast icon stays neutral. `ChangeBadge` and `HealthFactor` use the two colours.
3. Health factor tiers follow `src/fusion/lib/hf.ts` only. No screen may copy the thresholds.
4. Amount wells and text fields show no ring while you type in them. The caret shows the place. Buttons, links and tabs keep the amber keyboard ring. The red ring of a bad value stays.
5. Labels, numbers and buttons do not show a text selection when you touch or drag them. Text in inputs and text areas stays selectable, so copy and paste work. The rule is in `fusion.css` on `.fusion-root` and `.fusion-layer`.
6. A disabled or busy button stays focusable. `Button` sets `aria-disabled` and ignores the user action.
7. Every icon button needs an `aria-label`. The type of `IconButton` requires it.
8. Use `.fu-pill-bar` for the mobile tab bar. The glass utilities in the gallery remain available for its demo.
9. With `prefers-reduced-motion`, the spinner, the pulse, the toast entry, the countdown bar and the overlay fades all stop.
10. Amounts are decimal strings. Format them only with `src/fusion/lib/format.ts`.

## Open items
1. The task asked for Figtree weights 400 to 700. The boards use weight 800 for hero numbers and the large buttons, so the kit also loads 800.
2. The boards have no overlapped pair icon. `PairIcon` shows the base logo. The `overlap` prop draws two logos if the owner asks for it.
3. The underline variant of `Tabs` has no board. No screen uses it today.
4. The mobile toast has no countdown bar, as in the board. The desktop success toast has one unless the call sets `countdown: false`. The bar stops when the toast pauses and runs again with the time that remains.
5. The busy spinner in a `Button` uses the light ring on the chip fill. The spec lists a dark ring, which is not visible on that fill.
6. `Sheet` depends on vaul 0.9.9. Test it on a real iPhone before launch.

## New terms
- **kit**: the set of primitives in `src/fusion/ui`. **gallery**: the `/dev/kit` page.
- **layer class**: `layerClass`, the class for portaled surfaces.
