"use client"

/**
 * Presentational pieces of the login family: method marks, saved account tile and rows, provider buttons, status lines,
 * the 6 box code field and the setup steps. They hold no data. The login overlay (`LoginView`) feeds them.
 * Measurements come from the boards G-Login and G-Login-Mobile (design-v2/project).
 */
import * as React from "react"

import { cn } from "../../lib/cn"
import type { LoginMethod, SavedAccount } from "../../data"
import { LEGAL_LINKS } from "../../shell/links"
import {
  Button,
  IconApple,
  IconCheck,
  IconClose,
  IconGoogle,
  IconInfo,
  IconMail,
  IconPasskey,
  IconWarning,
  IconWifiOff,
  Input,
  Spinner,
  type IconProps,
} from "../../ui"

/** A key: the "passkey" mark on the session-ended dialog and on "Add a passkey" (boards N-Global-LoggedOut, N-Account-Welcome). */
export function IconKey({ size = 20, strokeWidth = 1.75, className, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    >
      <circle cx="8" cy="12" r="3.5" />
      <path d="M11.5 12H21M17.5 12v3M20.5 12v2" />
    </svg>
  )
}

/** "ZE" for "zee", "MT" for "monad.trader". */
export function initialsOf(name: string): string {
  const t = name.trim()
  if (!t) return "?"
  const words = t.split(/[\s._-]+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return t.slice(0, 2).toUpperCase()
}

const METHOD_LABEL: Record<LoginMethod, string> = {
  passkey: "Logs in with a passkey",
  google: "Logs in with Google",
  apple: "Logs in with Apple",
  email: "Logs in with email",
}

/** The small mark after the email: how this account logs in. */
export function MethodMark({ method, size = 14 }: { method: LoginMethod; size?: number }) {
  return (
    <span role="img" aria-label={METHOD_LABEL[method]} className="flex flex-none text-fu-text-2">
      {method === "passkey" ? <IconPasskey size={size} /> : method === "google" ? <IconGoogle size={size} /> : method === "apple" ? <IconApple size={size} className="text-fu-text" /> : <IconMail size={size} />}
    </span>
  )
}

/** The grey, borderless text button of the boards: 44px high, 14/600 in the text colour. */
export const TextButton = React.forwardRef<HTMLButtonElement, React.ComponentProps<typeof Button>>(function TextButton({ className, ...props }, ref) {
  return <Button ref={ref} variant="ghost" size="lg" className={cn("px-4 text-fu-14 text-fu-text hover:bg-fu-hover hover:text-fu-text", className)} {...props} />
})

// Saved accounts ---------------------------------------------------------------------------------------------------

export function Monogram({ name, size }: { name: string; size: 36 | 48 | 52 }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex flex-none items-center justify-center rounded-fu-round bg-fu-chip font-bold text-fu-text",
        size === 52 ? "h-[52px] w-[52px] text-fu-17" : size === 48 ? "h-12 w-12 text-fu-16" : "h-9 w-9 text-fu-15"
      )}
    >
      {initialsOf(name)}
    </span>
  )
}

function AccountText({ account, big }: { account: SavedAccount; big?: boolean }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className={cn("truncate font-semibold text-fu-text", big ? "text-fu-17 leading-[22px]" : "text-fu-15 leading-[22px]")}>{account.name}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="min-w-0 truncate text-fu-13 leading-[18px] text-fu-text-2">{account.email ?? ""}</span>
        <MethodMark method={account.method} />
      </span>
    </span>
  )
}

/** The last account, large, with its amber "Log in as <name>" button inside (Return layout). */
export function SavedTile({ account, offline, busy, onLogin }: { account: SavedAccount; offline: boolean; busy?: boolean; onLogin: () => void }) {
  return (
    // No background, so no padding: the avatar and the button sit on the 16 px edges of the sheet, and the gaps above and below
    // are the 16 px of the list, like the form below.
    <div className="flex flex-col gap-4">
      <div className="flex min-w-0 items-center gap-3.5">
        <Monogram name={account.name} size={52} />
        <AccountText account={account} big />
      </div>
      <Button variant="primary" size="2xl" fullWidth disabled={offline} loading={busy} onClick={onLogin}>
        Log in as {account.name}
      </Button>
    </div>
  )
}

/** Another saved account: a 60px row. The tile logs in, the x removes the account from this device. */
export function SavedRow({ account, offline, onLogin, onRemove }: { account: SavedAccount; offline: boolean; onLogin: () => void; onRemove: () => void }) {
  return (
    // The row reaches 12 px past the content edge on each side, so the hover fill has room while the avatar sits on the 16 px edge
    // and the x lines up under the Close x of the header.
    <div className="-mx-3 flex h-[60px] items-center gap-1 rounded-fu-block pr-2.5">
      <button
        type="button"
        aria-label={`Log in as ${account.name}`}
        disabled={offline}
        onClick={onLogin}
        className={cn(
          "flex h-full min-w-0 flex-1 items-center gap-3 rounded-fu-block border-0 bg-transparent px-3 text-left",
          offline ? "cursor-default opacity-40" : "cursor-pointer hover:bg-fu-chip"
        )}
      >
        <Monogram name={account.name} size={36} />
        <AccountText account={account} />
      </button>
      <button
        type="button"
        aria-label={`Remove ${account.name} from this device`}
        disabled={offline}
        onClick={onRemove}
        className={cn(
          "flex h-11 w-11 flex-none items-center justify-center rounded-fu-pill border-0 bg-transparent text-fu-text-2",
          offline ? "cursor-default opacity-40" : "cursor-pointer hover:bg-fu-hover"
        )}
      >
        <IconClose size={18} />
      </button>
    </div>
  )
}

// Form -------------------------------------------------------------------------------------------------------------

/** Google and Apple: white, full width, 52px. */
export function ProviderButtons({ offline, onGoogle, onApple }: { offline: boolean; onGoogle: () => void; onApple: () => void }) {
  return (
    <>
      <Button variant="brand" size="2xl" fullWidth className="gap-2.5 font-semibold" disabled={offline} onClick={onGoogle}>
        <IconGoogle size={20} />
        Continue with Google
      </Button>
      <Button variant="brand" size="2xl" fullWidth className="gap-2.5 font-semibold" disabled={offline} onClick={onApple}>
        <IconApple size={20} className="text-black" />
        Continue with Apple
      </Button>
    </>
  )
}

export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-fu-13 leading-4 text-fu-text-2">
      <span className="h-px flex-1 bg-fu-line-2" />
      or
      <span className="h-px flex-1 bg-fu-line-2" />
    </div>
  )
}

export const EmailField = React.forwardRef<HTMLInputElement, { value: string; onChange: (v: string) => void; onSubmit: () => void; disabled: boolean; error?: string | null }>(
  function EmailField({ value, onChange, onSubmit, disabled, error }, ref) {
    return (
      <Input
        ref={ref}
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="username webauthn"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="you@email.com"
        leadingIcon={<IconMail size={20} />}
        className="font-normal placeholder:text-fu-text-2"
        value={value}
        disabled={disabled}
        error={error}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault()
            onSubmit()
          }
        }}
      />
    )
  }
)

// Status ------------------------------------------------------------------------------------------------------------

/** "You’re offline. Log in when you’re back online." */
export function OfflineLine() {
  return (
    <div role="status" className="flex items-center gap-2.5 rounded-fu-block px-4 py-3 text-fu-14 text-fu-text-2">
      <IconWifiOff size={18} className="flex-none" />
      <span>You’re offline. Log in when you’re back online.</span>
    </div>
  )
}

/** The undo bar under the form: "zee removed from this device" and "Undo". */
export function UndoBar({ text, onUndo }: { text: string; onUndo: () => void }) {
  return (
    <div role="status" className="flex h-12 items-center justify-between gap-2 rounded-fu-block pl-4 pr-1">
      <span className="min-w-0 truncate text-fu-14 text-fu-text">{text}</span>
      <TextButton className="flex-none" onClick={onUndo}>
        Undo
      </TextButton>
    </div>
  )
}

/** "By continuing you agree to the Terms and Privacy Policy." Each link shows only when its URL is set, and with neither set the line hides. */
export function TermsLine() {
  const link = "text-fu-text underline decoration-[rgba(245,245,247,0.4)] underline-offset-[3px] hover:decoration-fu-text"
  const terms = LEGAL_LINKS.terms && (
    <a className={link} href={LEGAL_LINKS.terms} target="_blank" rel="noopener noreferrer">
      Terms
    </a>
  )
  const privacy = LEGAL_LINKS.privacy && (
    <a className={link} href={LEGAL_LINKS.privacy} target="_blank" rel="noopener noreferrer">
      Privacy Policy
    </a>
  )
  if (!terms && !privacy) return null
  return (
    <p className="m-0 text-center text-fu-13 leading-5 text-fu-text-2">
      By continuing you agree to the{" "}
      {terms}
      {terms && privacy && " and "}
      {privacy}.
    </p>
  )
}

/** A line with an icon: red with a warning triangle (an error) or grey with an info mark (neutral). */
export function Note({ tone, children, id, size = 14 }: { tone: "error" | "neutral"; children: React.ReactNode; id?: string; size?: 14 | 16 }) {
  const text = size === 16 ? "text-fu-16 font-semibold" : "text-fu-14"
  return (
    <div id={id} role={tone === "error" ? "alert" : "status"} className={cn("flex items-start gap-2", text, size === 16 ? "leading-6" : "leading-5", tone === "error" ? "text-fu-down" : "text-fu-text-2")}>
      <span className={cn("flex flex-none", size === 16 ? "pt-[3px]" : "pt-px")}>{tone === "error" ? <IconWarning size={18} /> : <IconInfo size={18} />}</span>
      <span className="min-w-0">{children}</span>
    </div>
  )
}

// Method panel (passkey, Google, Apple) ----------------------------------------------------------------------------

export function PanelMark({ kind }: { kind: "passkey" | "google" | "apple" }) {
  return (
    <span className="flex h-16 w-16 items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
      {kind === "passkey" ? <IconPasskey size={28} /> : kind === "google" ? <IconGoogle size={28} /> : <IconApple size={28} />}
    </span>
  )
}

/** The big line of the method panel: a spinner and a sentence while waiting, a neutral sentence, or a red one. */
export function PanelLine({ tone, children }: { tone: "wait" | "neutral" | "error"; children: React.ReactNode }) {
  if (tone === "wait") {
    return (
      <div role="status" aria-live="polite" className="flex items-center gap-2.5 text-fu-16 font-semibold leading-6">
        <Spinner size={18} ring="rgba(245,245,247,0.25)" />
        <span>{children}</span>
      </div>
    )
  }
  if (tone === "neutral") {
    return (
      <div role="status" className="text-fu-16 font-semibold leading-6 text-fu-text-2">
        {children}
      </div>
    )
  }
  return (
    <div role="alert" className="flex items-start gap-2 text-left text-fu-16 font-semibold leading-6 text-fu-down">
      <span className="flex flex-none pt-[3px]">
        <IconWarning size={18} />
      </span>
      <span>{children}</span>
    </div>
  )
}

// Code (6 boxes) -----------------------------------------------------------------------------------------------------

export type OtpState = "idle" | "verifying" | "wrong" | "expired"

/**
 * Six boxes over one invisible numeric input: typing, paste and SMS autofill (`one-time-code`) all work. The box after the last
 * digit has the amber focus border. Wrong code: red borders on every box. While the code is checked the input is off.
 */
export function OtpInput({ value, onChange, state, describedBy, autoFocus }: { value: string; onChange: (v: string) => void; state: OtpState; describedBy?: string; autoFocus?: boolean }) {
  const [focused, setFocused] = React.useState(false)
  const editable = state !== "verifying"
  return (
    <div className="relative grid grid-cols-6 gap-2">
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const active = focused && editable && state !== "wrong" && state !== "expired" && i === Math.min(value.length, 5) && value.length < 6
        return (
          <div
            key={i}
            aria-hidden="true"
            className={cn(
              "box-border flex h-[60px] items-center justify-center rounded-fu-block border-2 border-solid bg-fu-chip text-fu-24 font-bold text-fu-text",
              state === "wrong" ? "border-fu-down" : active ? "border-fu-amber" : "border-transparent"
            )}
          >
            {value[i] ?? ""}
          </div>
        )
      })}
      {editable && (
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          aria-label="6-digit code"
          aria-describedby={describedBy}
          aria-invalid={state === "wrong" || state === "expired" ? true : undefined}
          autoFocus={autoFocus}
          value={value}
          data-no-ring=""
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="absolute inset-0 m-0 h-full w-full cursor-text border-0 bg-transparent p-0 text-[16px] text-transparent opacity-0 caret-transparent outline-none"
        />
      )}
    </div>
  )
}

// Setup steps ----------------------------------------------------------------------------------------------------------

const SETUP_STEPS = ["Creating your account", "Creating your wallet"] as const

/** The two steps of a new account. `stage` 1: the first runs. 2: the first is done. 3: both are done. `failed` marks the running step. */
export function SetupSteps({ stage, failed }: { stage: 1 | 2 | 3; failed: boolean }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-1 rounded-fu-block px-4 py-3">
      {SETUP_STEPS.map((label, i) => {
        const n = i + 1
        const isFailed = failed && n === stage
        const done = n < stage
        const active = !isFailed && n === stage
        return (
          <div key={label} className={cn("flex h-8 items-center gap-3 text-fu-15 font-semibold", active || isFailed ? "text-fu-text" : "text-fu-text-2")}>
            <span className="flex h-5 w-5 flex-none items-center justify-center">
              {done ? (
                <span className="flex text-fu-up">
                  <IconCheck size={16} />
                </span>
              ) : active ? (
                <Spinner size={16} ring="rgba(245,245,247,0.25)" />
              ) : isFailed ? (
                <span className="flex text-fu-down">
                  <IconClose size={18} />
                </span>
              ) : (
                <span className="h-1.5 w-1.5 rounded-fu-round bg-fu-radio-ring" />
              )}
            </span>
            {label}
          </div>
        )
      })}
    </div>
  )
}
