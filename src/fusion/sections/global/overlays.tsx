"use client"

/**
 * The global overlays that the shell mounts (`shell/OverlayHost.tsx`):
 *
 *   PresetsOverlay    "Trading presets" dialog (status bar chip). Desktop only: on mobile the presets live in Settings.
 *   SlippageOverlay   Slippage for one order. A sheet on mobile, a dialog on desktop (the ticket popover has its own).
 *   InstallOverlay    Install dialog (Chromium, desktop), install sheet (Chromium, mobile) and the iOS steps sheet.
 *   UpdateOverlay     "Update available" card: bottom right on desktop, top on mobile.
 *
 * Boards: N-Global-Presets-Open, G-Presets, N-Global-Slippage-Mobile, G-Slippage, N-Global-PWA, G-PWA-Mobile,
 * N-Global-PWA-iOS-Mobile, N-Global-Update, N-Global-Update-Mobile.
 */
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { usePwa } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { overlays, type PresetsOverlayProps, type SlippageOverlayProps } from "@/fusion/state/overlays"
import { GweiMark, IconRefresh, Spinner } from "@/fusion/ui"
import { CloseCircle, DialogFrame, FrameTitle, SheetFrame, SheetTitle } from "./frame"
import { PresetsEditor } from "./presets"
import { SlippageEditor } from "./slippage"

// ---------------------------------------------------------------------------------------------------------------------
// Trading presets
// ---------------------------------------------------------------------------------------------------------------------

/** Trading presets dialog (`overlays.open("presets", { tab })`). Desktop only. */
export function PresetsOverlay({ tab }: PresetsOverlayProps) {
  const router = useRouter()
  const desktop = useIsDesktop()
  const close = () => overlays.close("presets")

  // Below 1024px there is no dialog: the presets are a section of Settings.
  useEffect(() => {
    if (typeof window.matchMedia === "function" && !window.matchMedia("(min-width: 1024px)").matches) {
      overlays.close("presets")
      router.push("/settings/presets")
    }
  }, [router])
  if (!desktop) return null

  return (
    <DialogFrame open onOpenChange={(o) => !o && close()} label="Trading presets" hasTitle width={520} padding={24} className="gap-4">
      <div className="flex h-8 flex-none items-center justify-between">
        <FrameTitle className="m-0 text-fu-20 font-bold leading-8">Trading presets</FrameTitle>
        <CloseCircle size={32} />
      </div>
      <PresetsEditor layout="desktop" initialTab={tab} />
    </DialogFrame>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Slippage
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Slippage for the order that is open (`overlays.open("slippage", { from, slippageBps, maxImpactBps, onChange })`).
 * It keeps its own copy of the two values and calls `onChange` for every change, so the ticket is always current.
 * `from: "adjust"` rings "Max price impact".
 */
export function SlippageOverlay({ from, slippageBps, maxImpactBps, onChange }: SlippageOverlayProps) {
  const desktop = useIsDesktop()
  const [values, setValues] = useState({ slippageBps, maxImpactBps })
  const close = () => overlays.close("slippage")
  const change = (next: { slippageBps: number; maxImpactBps: number }) => {
    setValues(next)
    // `onChange` is missing when a development `?__overlay=slippage` opens the overlay without code.
    if (typeof onChange === "function") onChange(next)
  }
  const focusImpact = from === "adjust"

  if (desktop) {
    return (
      <DialogFrame open onOpenChange={(o) => !o && close()} label="Slippage" hasTitle width={360} padding={20} elevated>
        <SlippageEditor
          layout="desktop"
          value={values.slippageBps}
          maxImpact={values.maxImpactBps}
          onChange={change}
          focusImpact={focusImpact}
          renderTitle={(cls) => <FrameTitle className={cls}>Slippage</FrameTitle>}
        />
      </DialogFrame>
    )
  }
  return (
    <SheetFrame open onOpenChange={(o) => !o && close()} label="Slippage" hasTitle gap={20} padX={16}>
      <SlippageEditor
        layout="mobile"
        value={values.slippageBps}
        maxImpact={values.maxImpactBps}
        onChange={change}
        focusImpact={focusImpact}
        headerEnd={<CloseCircle size={44} sheet />}
        renderTitle={(cls) => <SheetTitle className={cls}>Slippage</SheetTitle>}
      />
    </SheetFrame>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Install
// ---------------------------------------------------------------------------------------------------------------------

function BenefitRow({ icon, children, large }: { icon: React.ReactNode; children: React.ReactNode; large: boolean }) {
  return (
    <li className={cn("flex items-center font-medium", large ? "h-11 gap-4 text-fu-16" : "h-10 gap-3 text-fu-14")}>
      <span className="flex flex-none text-fu-text-2">{icon}</span>
      {children}
    </li>
  )
}

const ICON_PROPS = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const

const WindowIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="3" y="4.5" width="18" height="15" rx="3" />
    <path d="M3 9h18" />
  </svg>
)
const DockIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="3.5" y="15.5" width="17" height="4.5" rx="2" />
    <rect x="5.5" y="5" width="5.5" height="7" rx="1.5" />
    <rect x="13" y="5" width="5.5" height="7" rx="1.5" />
  </svg>
)
const PhoneIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="6" y="2.5" width="12" height="19" rx="3" />
    <path d="M10.5 18.5h3" />
  </svg>
)
const FullScreenIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />
  </svg>
)
const ShareIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M6 11H5a1 1 0 0 0-1 1v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a1 1 0 0 0-1-1h-1" />
  </svg>
)
const AddSquareIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8.5v7M8.5 12h7" />
  </svg>
)

function AppTile() {
  return (
    <span aria-hidden="true" className="flex h-14 w-14 flex-none items-center justify-center rounded-fu-block bg-fu-ground">
      <GweiMark width={32} />
    </span>
  )
}

/**
 * Install Gwei. The platform picks the variant:
 *   Chromium on desktop   dialog, 400px, 56px above the bottom edge: "Install" (the one amber button) and "Not now"
 *   Chromium on mobile    sheet: the same two buttons
 *   iPhone Safari         sheet with the two "Add to Home Screen" steps and "Got it" (no primary button)
 * "Install" starts the browser prompt. "Not now" hides the prompt for 7 days. Close hides it until the page reloads.
 */
export function InstallOverlay() {
  const pwa = usePwa()
  const desktop = useIsDesktop()
  const ios = pwa.data?.platform === "ios"
  const [installing, setInstalling] = useState(false)
  const close = () => overlays.close("install")
  const later = () => {
    void pwa.dismissInstall("later")
    close()
  }
  const dismiss = () => {
    void pwa.dismissInstall("close")
    close()
  }
  const install = async () => {
    if (installing) return
    setInstalling(true)
    try {
      await pwa.promptInstall()
    } finally {
      setInstalling(false)
      close()
    }
  }

  if (!pwa.data) return null

  if (ios) {
    return (
      <SheetFrame open onOpenChange={(o) => !o && dismiss()} label="Install Gwei" hasTitle gap={0} padX={24}>
        <div className="relative flex flex-col">
          <CloseCircle size={44} sheet className="absolute right-[-8px] top-[3px] text-fu-text-2" />
          <div className="mt-6 flex h-14 items-center gap-4 pr-[52px]">
            <AppTile />
            <div className="flex flex-col">
              <SheetTitle className="m-0 text-fu-22 font-bold">Install Gwei</SheetTitle>
              <span className="text-fu-15 leading-5 text-fu-text-2">Add it to your home screen</span>
            </div>
          </div>
          <ul className="m-0 mt-6 flex list-none flex-col p-0">
            <BenefitRow large icon={<PhoneIcon />}>
              Open from your home screen
            </BenefitRow>
            <BenefitRow large icon={<FullScreenIcon />}>
              Full screen, no browser bars
            </BenefitRow>
          </ul>
          <ol aria-label="Add Gwei to your home screen" className="m-0 mt-4 flex list-none flex-col gap-4 rounded-fu-panel p-4">
            <li className="flex items-center gap-3 text-fu-16 leading-[22px]">
              <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-14 font-bold">
                1
              </span>
              <span>
                Tap Share{" "}
                <span role="img" aria-label="Share" className="mx-0.5 inline-flex align-[-3px] text-fu-text">
                  <ShareIcon />
                </span>{" "}
                in Safari&apos;s toolbar
              </span>
            </li>
            <li className="flex items-center gap-3 text-fu-16 leading-[22px]">
              <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-14 font-bold">
                2
              </span>
              <span>
                Choose <span className="font-bold">Add to Home Screen</span>{" "}
                <span aria-hidden="true" className="mx-0.5 inline-flex align-[-3px] text-fu-text">
                  <AddSquareIcon />
                </span>
              </span>
            </li>
          </ol>
          <button type="button" onClick={later} className="mt-6 h-[52px] cursor-pointer rounded-fu-pill border-0 bg-fu-chip text-fu-17 font-bold text-fu-text hover:bg-fu-hover">
            Got it
          </button>
        </div>
      </SheetFrame>
    )
  }

  if (!desktop) {
    return (
      <SheetFrame open onOpenChange={(o) => !o && dismiss()} label="Install Gwei" hasTitle gap={0} padX={24}>
        <div className="relative flex flex-col">
          <CloseCircle size={44} sheet className="absolute right-[-8px] top-[3px]" />
          <div className="mt-6 flex h-14 items-center gap-4 pr-[52px]">
            <AppTile />
            <div className="flex flex-col">
              <SheetTitle className="m-0 text-fu-22 font-bold">Install Gwei</SheetTitle>
              <span className="text-fu-15 leading-5 text-fu-text-2">Add it to your home screen</span>
            </div>
          </div>
          <ul className="m-0 mt-6 flex list-none flex-col p-0">
            <BenefitRow large icon={<PhoneIcon />}>
              Open from your home screen
            </BenefitRow>
            <BenefitRow large icon={<FullScreenIcon />}>
              Full screen, no browser bars
            </BenefitRow>
          </ul>
          <button
            type="button"
            onClick={() => void install()}
            aria-busy={installing || undefined}
            className="mt-6 h-[52px] cursor-pointer rounded-fu-pill border-0 bg-fu-amber text-fu-17 font-extrabold text-fu-ink hover:bg-fu-amber-hover"
          >
            Install
          </button>
          <button type="button" onClick={later} className="mt-2 h-11 cursor-pointer rounded-fu-pill border-0 bg-transparent text-fu-16 font-semibold text-fu-text-2 hover:text-fu-text">
            Not now
          </button>
        </div>
      </SheetFrame>
    )
  }

  return (
    <DialogFrame open onOpenChange={(o) => !o && dismiss()} label="Install Gwei" hasTitle width={400} placement="bottom" padding={24} elevated>
      <CloseCircle size={40} className="absolute right-4 top-4" />
      <div className="flex h-14 items-center gap-4 pr-12">
        <AppTile />
        <div className="flex flex-col">
          <FrameTitle className="m-0 text-fu-20 font-bold">Install Gwei</FrameTitle>
          <span className="text-fu-14 text-fu-text-2">Add it to this computer</span>
        </div>
      </div>
      <ul className="m-0 mt-4 flex list-none flex-col p-0">
        <BenefitRow large={false} icon={<WindowIcon />}>
          Opens in its own window
        </BenefitRow>
        <BenefitRow large={false} icon={<DockIcon />}>
          Launch it from your dock or Start menu
        </BenefitRow>
      </ul>
      <button
        type="button"
        onClick={() => void install()}
        aria-busy={installing || undefined}
        className="mt-5 h-12 cursor-pointer rounded-fu-pill border-0 bg-fu-amber text-fu-16 font-bold text-fu-ink hover:bg-fu-amber-hover"
      >
        Install
      </button>
      <button type="button" onClick={later} className="mt-2 h-10 cursor-pointer rounded-fu-pill border-0 bg-transparent text-fu-14 font-semibold text-fu-text-2 hover:bg-fu-chip hover:text-fu-text">
        Not now
      </button>
    </DialogFrame>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------------------------------------------------

/**
 * "Update available" card. Bottom right on desktop (above the status bar), top of the screen on mobile. It does not trap
 * focus and it has no scrim: the page stays usable. "Update" swaps the service worker and reloads the page; while it runs the
 * button reads "Updating" with a spinner and "Later" does not respond. "Later" hides the card for 24 hours.
 */
export function UpdateOverlay() {
  const pwa = usePwa()
  const [updating, setUpdating] = useState(false)
  const update = async () => {
    if (updating) return
    setUpdating(true)
    try {
      await pwa.applyUpdate()
    } finally {
      // Live mode reloads the page and never gets here. The mock clears the update and closes the card.
      setUpdating(false)
    }
  }
  const later = () => {
    if (updating) return
    void pwa.dismissUpdate()
    overlays.close("update")
  }
  return (
    <section
      role="status"
      aria-labelledby="update-title"
      className={cn(
        "fusion-layer fixed z-fu-toast box-border flex flex-col gap-4 rounded-fu-panel bg-fu-panel p-4 text-fu-text shadow-fu-menu",
        "left-4 right-4 top-[max(8px,env(safe-area-inset-top))]",
        "lg:bottom-10 lg:left-auto lg:right-4 lg:top-auto lg:w-[360px]"
      )}
    >
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text lg:h-8 lg:w-8">
          <IconRefresh size={20} className="lg:hidden" />
          <IconRefresh size={18} className="hidden lg:block" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 lg:pt-1.5">
          <h2 id="update-title" className="m-0 text-fu-16 font-semibold leading-5 lg:text-fu-15">
            Update available
          </h2>
          <p className="m-0 text-fu-14 leading-5 text-fu-text-2 lg:text-fu-13 lg:leading-[18px]">A new version of Gwei is ready. Updating reloads the page.</p>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={later}
          aria-disabled={updating || undefined}
          className="h-11 flex-1 cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-5 text-fu-15 font-semibold text-fu-text hover:bg-fu-hover lg:h-10 lg:flex-none lg:text-fu-14"
        >
          Later
        </button>
        <button
          type="button"
          onClick={() => void update()}
          aria-busy={updating || undefined}
          className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-fu-pill border-0 bg-fu-amber px-6 text-fu-15 font-bold text-fu-ink hover:bg-fu-amber-hover lg:h-10 lg:flex-none lg:text-fu-14"
        >
          {updating && <Spinner size={16} tone="ink" ring="rgba(8,8,14,0.24)" />}
          {updating ? "Updating" : "Update"}
        </button>
      </div>
    </section>
  )
}
