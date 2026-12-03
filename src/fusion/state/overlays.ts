/**
 * Overlay store. Overlays that many pages open mount once in the shell (`OverlayHost`) and open through this store.
 *
 *   import { overlays, useOverlay, openLogin } from "@/fusion/state/overlays"
 *
 *   openLogin({ reason: "trade" })                      // from any code, also outside React
 *   overlays.open("deposit", { token: address })
 *   const search = useOverlay("search")                 // in a component: { open, props, show(), hide() }
 *   overlays.close("login")
 *
 * One overlay of each name can be open at once. Opening an overlay that is open replaces its props.
 * The store keeps no data that must survive a reload. Overlays that need the device store use the settings hooks.
 *
 * Components for the overlays live in the section folders (`src/fusion/sections/<unit>/overlays.tsx`).
 * `src/fusion/shell/OverlayHost.tsx` lists the file and the export of each name.
 */
import { create } from "zustand"

import type { Address } from "../data/types"

/** Why the login overlay opened. It picks the subtitle and where the user returns to. */
export type LoginReason = "gate" | "expired" | "trade" | "swap" | "supply" | "borrow" | "quickBuy" | "alert" | "watchlist" | "menu" | "other"

export interface LoginOverlayProps {
  reason?: LoginReason
  /** "Your session ended." and "Log in as <name>": the session ended while the user was logged in. */
  expired?: boolean
  /** Path to open after login. Default: stay on the page. */
  returnTo?: string
  /** Start with the saved account row of this id. */
  savedAccountId?: string
}

export interface WelcomeOverlayProps {
  /** First login of a new account. */
  isNewUser?: boolean
}

export interface DepositOverlayProps {
  /** Token to receive. Default MON. */
  token?: Address
}

export interface WithdrawOverlayProps {
  /** Token to send. Default MON. */
  token?: Address
  /** Wallet to send from. Default the active wallet. */
  wallet?: Address
}

export interface SearchOverlayProps {
  /** Text for the field. */
  query?: string
}

export type TokenSelectSide = "pay" | "receive" | "base" | "quote" | "other"

export interface TokenSelectOverlayProps {
  side: TokenSelectSide
  /** The token that is selected now. */
  selected?: Address | null
  /** Tokens that cannot be chosen (the other side of the pair). */
  exclude?: Address[]
  /** Called once with the chosen token. The host closes the overlay after it returns. */
  onSelect: (token: Address) => void
}

export interface PairSelectOverlayProps {
  /** The pair that is open now. */
  base?: Address | null
  onSelect: (pair: { base: Address; quote: Address; pairAddress?: Address | null }) => void
}

export interface PresetsOverlayProps {
  /** Preset tab to show: 0, 1 or 2. Default the active preset. */
  tab?: 0 | 1 | 2
}

export interface SlippageOverlayProps {
  /** "icon": the Lite slippage icon. "adjust": the "Adjust" link in the price impact row. */
  from: "icon" | "adjust"
  slippageBps: number
  maxImpactBps: number
  /** Applies to the order that is open only. */
  onChange: (value: { slippageBps: number; maxImpactBps: number }) => void
}

/** Props for each overlay name. `undefined` means the overlay takes none. */
export interface OverlayPropsMap {
  login: LoginOverlayProps
  welcome: WelcomeOverlayProps
  deposit: DepositOverlayProps
  withdraw: WithdrawOverlayProps
  search: SearchOverlayProps
  tokenSelect: TokenSelectOverlayProps
  pairSelect: PairSelectOverlayProps
  /** Account sheet (mobile). The desktop account menu is a popover that the account pill owns. */
  account: undefined
  /** Network sheet (mobile). The desktop network menu is a popover that the network chip owns. */
  network: undefined
  presets: PresetsOverlayProps
  slippage: SlippageOverlayProps
  install: undefined
  update: undefined
}

export type OverlayName = keyof OverlayPropsMap

export const OVERLAY_NAMES = [
  "login",
  "welcome",
  "deposit",
  "withdraw",
  "search",
  "tokenSelect",
  "pairSelect",
  "account",
  "network",
  "presets",
  "slippage",
  "install",
  "update",
] as const satisfies readonly OverlayName[]

type OpenMap = { [K in OverlayName]?: { props: OverlayPropsMap[K] } }

interface OverlayState {
  open: OpenMap
}

export const useOverlays = create<OverlayState>(() => ({ open: {} }))

/** An overlay without props takes no argument. An overlay whose props are all optional takes an optional argument. */
type OpenArgs<K extends OverlayName> = [OverlayPropsMap[K]] extends [undefined]
  ? []
  : {} extends OverlayPropsMap[K]
    ? [props?: OverlayPropsMap[K]]
    : [props: OverlayPropsMap[K]]

function openOverlay<K extends OverlayName>(name: K, ...args: OpenArgs<K>): void {
  const given = (args as unknown[])[0]
  const noProps = name === "account" || name === "network" || name === "install" || name === "update"
  const props = (noProps ? undefined : (given ?? {})) as OverlayPropsMap[K]
  useOverlays.setState((s) => ({ open: { ...s.open, [name]: { props } } }))
}

function closeOverlay(name: OverlayName): void {
  useOverlays.setState((s) => {
    if (!(name in s.open)) return s
    const next = { ...s.open }
    delete next[name]
    return { open: next }
  })
}

/** Call from anywhere. Safe on the server (it only changes the store). */
export const overlays = {
  open: openOverlay,
  close: closeOverlay,
  /** Close every overlay. A route change does not call this: the shell does it for the account and network sheets only. */
  closeAll(): void {
    useOverlays.setState({ open: {} })
  },
  isOpen(name: OverlayName): boolean {
    return name in useOverlays.getState().open
  },
}

/** Shortcuts for the overlays that most pages open. */
export const openLogin = (props: LoginOverlayProps = {}): void => openOverlay("login", props)
export const openDeposit = (props: DepositOverlayProps = {}): void => openOverlay("deposit", props)
export const openWithdraw = (props: WithdrawOverlayProps = {}): void => openOverlay("withdraw", props)
export const openSearch = (props: SearchOverlayProps = {}): void => openOverlay("search", props)

export interface OverlayHandle<K extends OverlayName> {
  open: boolean
  /** The props of the open overlay. `undefined` while it is closed. */
  props: OverlayPropsMap[K] | undefined
  show: (...args: OpenArgs<K>) => void
  hide: () => void
}

/** One overlay in a component. Re-renders when this overlay opens, closes or gets new props. */
export function useOverlay<K extends OverlayName>(name: K): OverlayHandle<K> {
  const entry = useOverlays((s) => s.open[name]) as { props: OverlayPropsMap[K] } | undefined
  return {
    open: !!entry,
    props: entry?.props,
    show: (...args: OpenArgs<K>) => openOverlay(name, ...args),
    hide: () => closeOverlay(name),
  }
}

/** True while this overlay is open. Cheaper than `useOverlay` when the props do not matter. */
export function useOverlayOpen(name: OverlayName): boolean {
  return useOverlays((s) => name in s.open)
}
