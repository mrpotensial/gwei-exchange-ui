/**
 * The Fusion shell. Sections import what they need from here:
 *
 *   import { RequireSession, Gate, ErrorView, MobileTopBar, TABBAR_SPACE } from "@/fusion/shell"
 *
 * `FusionFrame` and `FusionShell` are for the layout only: import them from their files. See docs/frontend/01-architecture.md.
 */
export { RequireSession, type RequireSessionProps } from "./RequireSession"
export { Gate, GATES, type GateProps, type GateName } from "./Gate"
export { ErrorView, type ErrorKind, type ErrorViewProps } from "./ErrorView"
export { MobileTopBar, MobileAvatarButton, MobileAccountSlot, TestnetChip } from "./MobileHeader"
export { WalletWorth } from "./AccountMenu"
export { NetworkDot, NETWORKS, useNetworkSwitch } from "./network"
export { initialsOf, useAccountSummary, useShellRoute, useTradeHref } from "./hooks"
export { NAV_ITEMS, TAB_ITEMS, TABBAR_SPACE, navFor, tradePath, type NavId } from "./routes"
export { LIVE_GREY } from "./ConnectionSignal"
