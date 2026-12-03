"use client"

/**
 * The login overlay body. One view for every board of the login family (09-account.md: G-Login and its visible copies) and for
 * the session-ended dialog (10-global.md: N-Global-LoggedOut). It reads the machine state and draws the right view:
 *   compact  the session-ended dialog: one account, "Log in as <name>", "Use another account"
 *   main     Return layout (saved accounts) and the first-visit form
 *   panel    passkey, Google or Apple in progress, cancelled, blocked, closed
 *   code     the 6 digit code
 *   setup    "Setting up your account"
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react"

import type { SavedAccount } from "../../data"
import { Button, IconChevronDown, IconChevronUp } from "../../ui"
import { cn } from "../../lib/cn"
import { useLoginMachine, type LoginState } from "./machine"
import { OverlayFrame } from "./frame"
import {
  EmailField,
  MethodMark,
  Monogram,
  Note,
  OfflineLine,
  OrDivider,
  OtpInput,
  PanelLine,
  PanelMark,
  ProviderButtons,
  SavedRow,
  SavedTile,
  SetupSteps,
  TermsLine,
  TextButton,
  UndoBar,
} from "./parts"
import { MethodIconPill } from "./compact"
import type { LoginResult } from "../../data"

export interface LoginViewProps {
  saved: SavedAccount[]
  offline: boolean
  /** "Your session ended." */
  expired: boolean
  /** Session ended and the shell sent the account: show the one-account dialog first. */
  sessionEnded: boolean
  onClose: () => void
  onLoggedIn: (result: LoginResult) => void
}

const RESEND_IDLE = "Resend code"

function useCountdown(until: number | null): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!until) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [until])
  return until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

export function LoginView({ saved, offline, expired, sessionEnded, onClose, onLoggedIn }: LoginViewProps) {
  const emailRef = useRef<HTMLInputElement>(null)
  const focusEmail = useCallback(() => emailRef.current?.focus(), [])
  const m = useLoginMachine({ onLoggedIn, focusEmail })
  const s = m.state

  const visible = saved.filter((a) => a.id !== s.removed?.id)
  const returning = visible.length > 0 || !!s.removed
  const isCode = s.step === "code" || s.step === "verifying" || s.step === "wrong" || s.step === "expired" || s.step === "resent"
  const isSetup = s.step === "setup" || s.step === "setupFail"
  const isPanel = !s.step && s.auth !== "idle"
  const isMain = !s.step && !isPanel
  const compactAccount = sessionEnded && isMain && !s.other && !s.removed ? visible[0] : undefined

  let title = returning ? "Welcome back" : "Log in or sign up"
  let sub: string | null = expired ? "Your session ended." : returning ? null : "No seed phrase, no extension."
  if (isCode) {
    title = "Check your email"
    sub = `We sent a 6-digit code to ${s.email}.`
  }
  if (isSetup) {
    title = "Setting up your account"
    sub = null
  }
  const compact = !!compactAccount

  return (
    <OverlayFrame title={title} sub={sub} onClose={onClose} gap={compact ? 20 : 16} mobileTitle={compact ? 24 : 22}>
      {compact ? (
        <CompactSessionEnded account={compactAccount} offline={offline} onLogin={() => m.loginSaved(compactAccount)} onOther={m.toggleOther} />
      ) : isMain ? (
        <MainView m={m} s={s} visible={visible} returning={returning} offline={offline} emailRef={emailRef} focusEmail={focusEmail} />
      ) : isPanel ? (
        <PanelView s={s} offline={offline} onCancel={m.cancel} onRetry={m.retry} onEmail={m.backToForm} />
      ) : isCode ? (
        <CodeView m={m} s={s} offline={offline} />
      ) : (
        <SetupView s={s} onRetry={m.setupRetry} />
      )}
    </OverlayFrame>
  )
}

// Session ended -----------------------------------------------------------------------------------------------------------

function CompactSessionEnded({ account, offline, onLogin, onOther }: { account: SavedAccount; offline: boolean; onLogin: () => void; onOther: () => void }) {
  return (
    <>
      {offline && <OfflineLine />}
      <div className="flex items-center gap-3">
        <Monogram name={account.name} size={48} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-fu-16 font-semibold leading-5 text-fu-text">{account.name}</span>
          <span className="truncate text-fu-14 text-fu-text-2">{account.email ?? ""}</span>
        </div>
        <MethodIconPill method={account.method} />
      </div>
      <div className="flex flex-col gap-2">
        <Button variant="primary" size="2xl" fullWidth disabled={offline} onClick={onLogin}>
          Log in as {account.name}
        </Button>
        <TextButton className="self-center text-fu-15" disabled={offline} onClick={onOther}>
          Use another account
        </TextButton>
      </div>
    </>
  )
}

// Main: Return layout and first-visit form ---------------------------------------------------------------------------------

function MainView({
  m,
  s,
  visible,
  returning,
  offline,
  emailRef,
  focusEmail,
}: {
  m: ReturnType<typeof useLoginMachine>
  s: LoginState
  visible: SavedAccount[]
  returning: boolean
  offline: boolean
  emailRef: RefObject<HTMLInputElement | null>
  focusEmail: () => void
}) {
  const open = !returning || s.other
  const tile = returning && !s.other ? visible[0] : undefined
  const rows = returning && !s.other ? visible.slice(1) : returning ? visible : []
  return (
    <>
      {offline && <OfflineLine />}
      {tile && <SavedTile account={tile} offline={offline} busy={s.sending} onLogin={() => m.loginSaved(tile)} />}
      {rows.length > 0 && (
        <div className="flex flex-col gap-1">
          {rows.map((a) => (
            <SavedRow key={a.id} account={a} offline={offline} onLogin={() => m.loginSaved(a)} onRemove={() => m.remove(a)} />
          ))}
        </div>
      )}
      {returning && (
        <TextButton className="self-center" aria-expanded={s.other} onClick={m.toggleOther}>
          Use another account
          <span className="flex text-fu-text-2">{s.other ? <IconChevronUp size={18} /> : <IconChevronDown size={18} />}</span>
        </TextButton>
      )}
      {open && <SignInForm m={m} s={s} offline={offline} emailRef={emailRef} focusEmail={focusEmail} />}
      {s.removed && <UndoBar text={`${s.removed.name} removed from this device`} onUndo={m.undo} />}
      <TermsLine />
    </>
  )
}

function SignInForm({
  m,
  s,
  offline,
  emailRef,
}: {
  m: ReturnType<typeof useLoginMachine>
  s: LoginState
  offline: boolean
  emailRef: RefObject<HTMLInputElement | null>
  focusEmail: () => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <ProviderButtons offline={offline} onGoogle={() => m.startOAuth("google")} onApple={() => m.startOAuth("apple")} />
      <OrDivider />
      <EmailField ref={emailRef} value={s.email} onChange={m.setEmail} onSubmit={() => m.continueEmail(s.email)} disabled={offline} error={s.formError} />
      <Button variant="primary" size="2xl" fullWidth disabled={offline} loading={s.sending} onClick={() => m.continueEmail(s.email)}>
        Continue
      </Button>
      <TextButton className="self-center" disabled={offline} onClick={m.startPasskey}>
        <span className="flex text-fu-text-2">
          <PasskeyGlyph />
        </span>
        Log in with a passkey
      </TextButton>
    </div>
  )
}

function PasskeyGlyph() {
  return <MethodMark method="passkey" size={18} />
}

// Passkey, Google, Apple -----------------------------------------------------------------------------------------------------

function PanelView({ s, offline, onCancel, onRetry, onEmail }: { s: LoginState; offline: boolean; onCancel: () => void; onRetry: () => void; onEmail: () => void }) {
  const name = s.provider === "apple" ? "Apple" : "Google"
  const mark = s.auth === "passkey" || s.auth === "cancelled" ? "passkey" : s.provider
  const wait = s.auth === "passkey" || s.auth === "oauth"
  const retry = s.auth === "cancelled" || s.auth === "blocked" || s.auth === "closed" || s.auth === "failed"
  const withEmail = s.auth === "cancelled" || s.auth === "blocked" || s.auth === "failed"
  return (
    <>
      {offline && <OfflineLine />}
      <div className="flex flex-col items-center gap-4 pb-1 pt-2 text-center">
        <PanelMark kind={mark} />
        {s.auth === "passkey" && <PanelLine tone="wait">Confirm with Face ID or your passkey.</PanelLine>}
        {s.auth === "oauth" && <PanelLine tone="wait">Continue in the {name} window</PanelLine>}
        {s.auth === "cancelled" && <PanelLine tone="neutral">Passkey cancelled.</PanelLine>}
        {s.auth === "closed" && <PanelLine tone="neutral">{name} sign-in was closed.</PanelLine>}
        {s.auth === "blocked" && <PanelLine tone="error">Your browser blocked the {name} window.</PanelLine>}
        {s.auth === "failed" && <PanelLine tone="error">Could not log in. Try again.</PanelLine>}
      </div>
      {wait && (
        <TextButton className="self-center" onClick={onCancel}>
          Cancel
        </TextButton>
      )}
      {retry && (
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="2xl" fullWidth disabled={offline} onClick={onRetry}>
            Try again
          </Button>
          {withEmail && (
            <TextButton className="self-center" onClick={onEmail}>
              Use email instead
            </TextButton>
          )}
        </div>
      )}
    </>
  )
}

// Code ---------------------------------------------------------------------------------------------------------------------------

function CodeView({ m, s, offline }: { m: ReturnType<typeof useLoginMachine>; s: LoginState; offline: boolean }) {
  const left = useCountdown(s.request?.resendAt ?? null)
  const wrongOrOld = s.step === "wrong" || s.step === "expired"
  const canResend = !offline && !s.sending && (wrongOrOld || left === 0)
  const waitText = `Resend in ${clock(left)}`
  return (
    <>
      {offline && <OfflineLine />}
      <div className="flex flex-col gap-3">
        <OtpInput
          value={s.code}
          onChange={m.setCode}
          state={s.step === "verifying" ? "verifying" : s.step === "wrong" ? "wrong" : s.step === "expired" ? "expired" : "idle"}
          describedBy="code-note"
          autoFocus
        />
        {s.step === "wrong" && (
          <Note tone="error" id="code-note">
            That code is wrong. Check it and try again.
          </Note>
        )}
        {s.step === "expired" && (
          <Note tone="error" id="code-note">
            That code has expired. Get a new one.
          </Note>
        )}
        {s.resendError && s.step !== "verifying" && !s.sending && s.step !== "resent" && (
          <Note tone="error" id="resend-note">
            {s.resendError}
          </Note>
        )}
        {s.step === "resent" && (
          <Note tone="neutral" id="code-note">
            New code sent.
          </Note>
        )}
        {s.step === "verifying" && (
          <div id="code-note" role="status" aria-live="polite" className="flex items-center gap-2 text-fu-14 text-fu-text-2">
            <span className="fu-spin box-border inline-block h-4 w-4 flex-none rounded-fu-round border-2 border-solid" style={{ borderColor: "rgba(245,245,247,0.25)", borderTopColor: "var(--text)" }} aria-hidden="true" />
            <span>Checking code</span>
          </div>
        )}
      </div>
      <div className="-mx-4 flex items-center justify-between gap-2">
        <span className="flex items-center pl-4 text-fu-14 text-fu-text-2">
          Wrong email?
          <TextButton className="px-2" onClick={m.backToForm}>
            Change
          </TextButton>
        </span>
        {canResend ? (
          <TextButton onClick={m.resend}>{RESEND_IDLE}</TextButton>
        ) : (
          <span className={cn("flex h-11 items-center px-4 text-fu-14 font-semibold text-fu-text-2")}>{waitText}</span>
        )}
      </div>
    </>
  )
}

// Setup --------------------------------------------------------------------------------------------------------------------------

function SetupView({ s, onRetry }: { s: LoginState; onRetry: () => void }) {
  const failed = s.step === "setupFail"
  return (
    <>
      <SetupSteps stage={s.cstage} failed={failed} />
      {failed && (
        <>
          <Note tone="error">Could not finish setting up.</Note>
          <Button variant="primary" size="2xl" fullWidth onClick={onRetry}>
            Try again
          </Button>
        </>
      )}
    </>
  )
}
