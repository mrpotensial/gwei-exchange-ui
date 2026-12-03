import * as React from "react"

/**
 * Icons drawn on the Fusion boards. Paths are copied from the boards (24 x 24 viewBox, stroke 1.75,
 * round caps and joins). Every icon takes `size` (default 20) and inherits `currentColor`.
 * An icon is decorative (`aria-hidden`) unless you pass `title`.
 */
export interface IconProps extends Omit<React.SVGProps<SVGSVGElement>, "ref" | "title"> {
  size?: number
  strokeWidth?: number
  /** Accessible name. Without it the icon is hidden from screen readers. */
  title?: string
}

function make(
  displayName: string,
  children: React.ReactNode,
  base: { fill?: string; strokeWidth?: number; stroke?: boolean; viewBox?: string } = {}
) {
  const { fill = "none", strokeWidth: sw = 1.75, stroke = true, viewBox = "0 0 24 24" } = base
  const Icon = ({ size = 20, strokeWidth, title, ...rest }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      fill={fill}
      {...(stroke
        ? {
            stroke: "currentColor",
            strokeWidth: strokeWidth ?? sw,
            strokeLinecap: "round" as const,
            strokeLinejoin: "round" as const,
          }
        : {})}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  )
  Icon.displayName = displayName
  return Icon
}

// Navigation and chrome ---------------------------------------------------------------------------

export const IconSearch = make("IconSearch", <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>)
export const IconSearchOff = make(
  "IconSearchOff",
  <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5M8.5 8.5l5 5M13.5 8.5l-5 5" /></>
)
export const IconGear = make(
  "IconGear",
  <>
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </>
)
export const IconSliders = make(
  "IconSliders",
  <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>
)
export const IconBell = make("IconBell", <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" />)
export const IconFilter = make("IconFilter", <path d="M4 5h16l-6 7v6l-4 2v-8z" />)
export const IconList = make("IconList", <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />)
export const IconGrid = make(
  "IconGrid",
  <>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
  </>
)
export const IconQr = make(
  "IconQr",
  <>
    <rect x="4" y="4" width="6" height="6" rx="1.5" />
    <rect x="14" y="4" width="6" height="6" rx="1.5" />
    <rect x="4" y="14" width="6" height="6" rx="1.5" />
    <path d="M14 14h2v2h-2zM18 18h2M14 19v1M19 14v1" />
  </>
)

// Chevrons, arrows, marks -------------------------------------------------------------------------

export const IconChevronDown = make("IconChevronDown", <path d="M6 9l6 6 6-6" />)
export const IconChevronUp = make("IconChevronUp", <path d="M6 15l6-6 6 6" />)
export const IconChevronLeft = make("IconChevronLeft", <path d="M15 18l-6-6 6-6" />)
export const IconChevronRight = make("IconChevronRight", <path d="M9 6l6 6-6 6" />)
export const IconClose = make("IconClose", <path d="M6 6l12 12M18 6L6 18" />)
/** The cross inside toast icon circles. */
export const IconCross = make("IconCross", <path d="M7 7l10 10M17 7L7 17" />)
export const IconCheck = make("IconCheck", <path d="M5 12.5l4.5 4.5L19 7.5" />, { strokeWidth: 2.25 })
export const IconPlus = make("IconPlus", <path d="M12 5v14M5 12h14" />)
export const IconMinus = make("IconMinus", <path d="M6 12h12" />)
export const IconArrowUp = make("IconArrowUp", <path d="M12 19V5M6 11l6-6 6 6" />)
export const IconArrowDown = make("IconArrowDown", <path d="M12 5v14M6 13l6 6 6-6" />)
export const IconArrowRight = make("IconArrowRight", <path d="M5 12h14M13 6l6 6-6 6" />)
/** Deposit points down into the wallet; Withdraw points up and out. */
export const IconDeposit = IconArrowDown
export const IconWithdraw = IconArrowUp
/** Flip pay and receive (mobile board). */
export const IconFlip = make("IconFlip", <path d="M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4" />)
/** Sort or flip (desktop board). */
export const IconSortArrows = make(
  "IconSortArrows",
  <path d="M8 4v16M8 20l-3-3M8 20l3-3M16 20V4M16 4l-3 3M16 4l3 3" />
)
export const IconSwapHorizontal = make("IconSwapHorizontal", <path d="M7 4L4 7l3 3M4 7h13M17 14l3 3-3 3M20 17H7" />)
export const IconRefresh = make("IconRefresh", <path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" />)
export const IconRefreshSmall = make("IconRefreshSmall", <path d="M20 12a8 8 0 11-2.5-5.8M20 4v5h-5" />, {
  strokeWidth: 2,
})
export const IconSync = make("IconSync", <path d="M20 11a8 8 0 0 0-14.5-4M4 5v3.5h3.5M4 13a8 8 0 0 0 14.5 4M20 19v-3.5h-3.5" />)

// Content ---------------------------------------------------------------------------------------

export interface StarProps extends IconProps {
  /** Filled star: the token is on the Watchlist. */
  filled?: boolean
}
export const IconStar = ({ filled, ...props }: StarProps) => (
  <IconStarBase {...props} fill={filled ? "currentColor" : "none"} />
)
const IconStarBase = make("IconStar", <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" />)
IconStar.displayName = "IconStar"

/** Quick buy glyph. Amber by default: one of the few amber items allowed besides the primary button. */
export const IconLightning = ({ color = "var(--amber)", ...props }: IconProps & { color?: string }) => (
  <IconLightningBase {...props} fill={color} stroke={color} />
)
const IconLightningBase = make("IconLightning", <path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z" />)
IconLightning.displayName = "IconLightning"

export const IconCopy = make(
  "IconCopy",
  <><rect x="9" y="9" width="11" height="11" rx="3" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></>
)
export const IconExternal = make(
  "IconExternal",
  <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
)
export const IconWallet = make(
  "IconWallet",
  <path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7V6a2 2 0 0 1 2-2h10M16 13.5h.01" />
)
export const IconLock = make("IconLock", <><rect x="5" y="11" width="14" height="9" rx="3" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>)
export const IconGlobe = make(
  "IconGlobe",
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
  </>
)
/** The network row in the account sheet. */
export const IconNetwork = make(
  "IconNetwork",
  <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>
)
export const IconShield = make("IconShield", <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z" />)
export const IconTrash = make(
  "IconTrash",
  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
)
export const IconLogout = make("IconLogout", <><path d="M14 4h3a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-3" /><path d="M10 16l-4-4 4-4M6 12h10" /></>)
export const IconMail = make("IconMail", <><rect x="3" y="5" width="18" height="14" rx="4" /><path d="M4 8l8 5 8-5" /></>)
export const IconEye = make(
  "IconEye",
  <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
)
export const IconWifiOff = make(
  "IconWifiOff",
  <>
    <path d="M2 2l20 20" />
    <path d="M8.5 16.5a5 5 0 0 1 7 0" />
    <path d="M5 12.86a10 10 0 0 1 5.17-2.69" />
    <path d="M19 12.86a10 10 0 0 0-2.01-1.51" />
    <path d="M2 8.82a15 15 0 0 1 4.17-2.65" />
    <path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76" />
    <path d="M12 20h.01" />
  </>
)
export const IconInbox = make(
  "IconInbox",
  <path d="M4 13l2.5-7.5A2 2 0 0 1 8.4 4h7.2a2 2 0 0 1 1.9 1.5L20 13M4 13v4a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-4M4 13h4.5l1 2h5l1-2H20" />
)

// Passkey and sign-in ---------------------------------------------------------------------------

/** Fingerprint: the passkey icon. */
export const IconPasskey = make(
  "IconPasskey",
  <>
    <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
    <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
    <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
    <path d="M2 12a10 10 0 0 1 18-6" />
    <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
    <path d="M8.65 22c.21-.66.45-1.32.57-2" />
    <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
    <path d="M21.8 16c.2-2 .131-5.354 0-6" />
  </>
)

/** Google "G". Four brand colours; it ignores currentColor. */
export const IconGoogle = make(
  "IconGoogle",
  <>
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </>,
  { stroke: false, viewBox: "0 0 48 48" }
)

/** Apple mark. Fills with currentColor (the brand button sets it to the ink colour). */
export const IconApple = make(
  "IconApple",
  <path
    fill="currentColor"
    d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
  />,
  { stroke: false }
)

// Status ------------------------------------------------------------------------------------------

export const IconInfo = make("IconInfo", <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>)
export const IconWarning = make(
  "IconWarning",
  <><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>
)
/** Alert icon in the Lend risk banner (drawn in --down by the caller). */
export const IconAlertTriangle = make("IconAlertTriangle", <><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17h.01" /></>)

// Chart tools -----------------------------------------------------------------------------------

export const IconCandles = make(
  "IconCandles",
  <><path d="M7 4v3M7 17v3M17 7v3M17 14v3" /><rect x="5" y="7" width="4" height="10" rx="1.5" /><rect x="15" y="10" width="4" height="4" rx="1.5" /></>
)
export const IconIndicators = make("IconIndicators", <path d="M8 20c0-8 1-14 5-14M5 11h6M13 13l6 6M19 13l-6 6" />)
export const IconFullscreen = make("IconFullscreen", <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />)
export const IconCamera = make("IconCamera", <><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>)
export const IconCalendar = make("IconCalendar", <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M8 3v4M16 3v4" /></>)
export const IconClock = make("IconClock", <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 2.5" /></>)
export const IconDepth = make("IconDepth", <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />)

// Social ------------------------------------------------------------------------------------------

/** The X mark as the status bar draws it. */
export const IconX = make("IconX", <path d="M5 4l14 16M19 4L5 20" />)
export const IconTelegram = make("IconTelegram", <><path d="M21 4L3 11l6 2.2L11 20l3.2-4.2L19 19z" /><path d="M9 13.2L21 4" /></>)
export const IconDiscord = make("IconDiscord", <path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.2A8 8 0 1 1 21 12z" />)

// Tab bar (mobile). Filled 24px symbols; the bar colours them -------------------------------------

export const IconTabTrade = make(
  "IconTabTrade",
  <>
    <rect x="5.5" y="3" width="1.5" height="18" rx="0.75" />
    <rect x="3.5" y="7" width="5.5" height="9" rx="1.5" />
    <rect x="11.25" y="2" width="1.5" height="17" rx="0.75" />
    <rect x="9.5" y="5.5" width="5.5" height="9" rx="1.5" />
    <rect x="17" y="5" width="1.5" height="16" rx="0.75" />
    <rect x="15" y="9" width="5.5" height="9" rx="1.5" />
  </>,
  { fill: "currentColor", stroke: false }
)
export const IconTabMarkets = make(
  "IconTabMarkets",
  <path d="M3 19.5a1.5 1.5 0 001.5 1.5h15a1.5 1.5 0 001.5-1.5V6.7a1 1 0 00-1.6-.8l-5.2 3.9-4.4-3.2a1 1 0 00-1.2 0L3.4 11.6a1 1 0 00-.4.8z" />,
  { fill: "currentColor", stroke: false }
)
export const IconTabLend = make(
  "IconTabLend",
  <path
    fillRule="evenodd"
    d="M12 3a9 9 0 100 18 9 9 0 000-18zM9 7.8a1.3 1.3 0 110 2.6 1.3 1.3 0 010-2.6zM15 13.6a1.3 1.3 0 110 2.6 1.3 1.3 0 010-2.6zM15.8 7.6l.9.9-8.5 8.5-.9-.9z"
  />,
  { fill: "currentColor", stroke: false }
)
export const IconTabPortfolio = make(
  "IconTabPortfolio",
  <>
    <path d="M10.5 3.1A9 9 0 1020.9 13.5a1 1 0 00-1-1.1h-8.4a1 1 0 01-1-1V4.1a1 1 0 00-1-1z" />
    <path d="M13.5 2.1a.9.9 0 00-1 .9v6.5a1 1 0 001 1H20a.9.9 0 00.9-1A9 9 0 0013.5 2.1z" />
  </>,
  { fill: "currentColor", stroke: false }
)

// Brand -----------------------------------------------------------------------------------------

/** The Gwei mark (two amber leaves). 32 x 25 in the top bar. */
export function GweiMark({ width = 32, className, ...rest }: Omit<React.SVGProps<SVGSVGElement>, "ref" | "width"> & { width?: number }) {
  return (
    <svg
      width={width}
      height={(width * 89) / 114}
      viewBox="0 0 114 89"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    >
      <path
        d="M42.301 86.639C29.6601 86.608 0.925338 55.4355 0.660687 43.2269C0.396035 31.0184 30.4681 -0.591255 43.4022 0.0219059C56.3364 0.635066 83.9011 30.3509 84.7499 42.852C85.5987 55.353 54.942 86.6701 42.301 86.639Z"
        fill="var(--logo-amber-light, #FFBC33)"
      />
      <path
        d="M70.6194 88.1262C57.9784 88.0952 29.2437 56.9227 28.979 44.7141C28.7144 32.5055 58.7865 0.895926 71.7206 1.50909C84.6547 2.12225 112.219 31.8381 113.068 44.3391C113.917 56.8402 83.2603 88.1572 70.6194 88.1262Z"
        fill="var(--amber, #FFAB00)"
      />
    </svg>
  )
}
