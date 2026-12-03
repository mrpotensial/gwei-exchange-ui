"use client"

/**
 * The login step machine. UI state only (`other`, `auth`, `step`, `code`...): every call goes through the auth hooks.
 * State names follow the board G-Login (design-v2/docs/09-account.md, "States"):
 *   auth  idle | passkey | cancelled | oauth | blocked | closed   (plus `failed`: a login that broke, no board)
 *   step  null | code | verifying | wrong | expired | resent | setup | setupFail
 * A result is applied only while its attempt is the latest one, so a "Cancel" or "Change" cannot be undone by a late answer.
 * A login that finishes is always handed to `onLoggedIn`, also when the user has cancelled in the meantime: the session is real.
 */
import { useCallback, useEffect, useRef, useState } from "react"

import {
  isServiceError,
  useAuthActions,
  useRemoveSavedAccount,
  useRestoreSavedAccount,
  type EmailCodeRequest,
  type LoginResult,
  type OAuthProvider,
  type SavedAccount,
  type SignUpProgress,
} from "../../data"

export type AuthPhase = "idle" | "passkey" | "cancelled" | "oauth" | "blocked" | "closed" | "failed"
export type CodeStep = null | "code" | "verifying" | "wrong" | "expired" | "resent" | "setup" | "setupFail"

type Attempt = { kind: "passkey" } | { kind: "oauth"; provider: OAuthProvider } | { kind: "saved"; account: SavedAccount }

export interface LoginState {
  /** "Use another account" is open: the form shows under the saved accounts. */
  other: boolean
  auth: AuthPhase
  provider: OAuthProvider
  step: CodeStep
  email: string
  code: string
  /** Setup: 1 the first step runs, 2 the first is done, 3 both are done. */
  cstage: 1 | 2 | 3
  request: EmailCodeRequest | null
  /** An email code is on its way. */
  sending: boolean
  /** A red line under the email field. */
  formError: string | null
  /** A red line on the code view: "Resend code" failed. */
  resendError: string | null
  /** The account that was just removed. The undo bar shows for 5 s. */
  removed: SavedAccount | null
}

export const UNDO_MS = 5000

const INITIAL: LoginState = {
  other: false,
  auth: "idle",
  provider: "google",
  step: null,
  email: "",
  code: "",
  cstage: 1,
  request: null,
  sending: false,
  formError: null,
  resendError: null,
  removed: null,
}

const EMAIL_FIELD_MESSAGES: Record<string, string> = {
  rate_limited: "Too many codes were requested. Wait a minute and try again.",
  unavailable: "Could not send the code. Try again.",
}

function codeOf(error: unknown): string {
  return isServiceError(error) ? error.code : "unknown"
}

export interface LoginMachineOptions {
  /** Called once for every login that finished (also a sign-up). */
  onLoggedIn: (result: LoginResult) => void
  /** Send the focus back to the email field ("Continue" with no "@"). */
  focusEmail: () => void
}

export function useLoginMachine({ onLoggedIn, focusEmail }: LoginMachineOptions) {
  const actions = useAuthActions()
  const removeMutation = useRemoveSavedAccount()
  const restoreMutation = useRestoreSavedAccount()
  const [state, setState] = useState<LoginState>(INITIAL)
  const run = useRef(0)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const last = useRef<Attempt | null>(null)
  const actionsRef = useRef(actions)
  actionsRef.current = actions
  const onLoggedInRef = useRef(onLoggedIn)
  onLoggedInRef.current = onLoggedIn

  const patch = useCallback((p: Partial<LoginState>) => setState((s) => ({ ...s, ...p })), [])
  /** Start a new attempt: every older answer is ignored from now on. */
  const next = useCallback(() => ++run.current, [])

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current)
      run.current += 1
    },
    []
  )

  // -- results ------------------------------------------------------------------------------------------------------
  const done = useCallback((result: LoginResult) => onLoggedInRef.current(result), [])

  /** Map a failed method (passkey, Google, Apple) to its board state. */
  const methodFailed = useCallback(
    (id: number, error: unknown, provider: OAuthProvider | null) => {
      if (id !== run.current) return
      switch (codeOf(error)) {
        case "passkey_cancelled":
          return patch({ auth: "cancelled" })
        case "popup_blocked":
          return patch({ auth: "blocked", ...(provider ? { provider } : {}) })
        case "popup_closed":
          return patch({ auth: "closed", ...(provider ? { provider } : {}) })
        default:
          return patch({ auth: "failed" })
      }
    },
    [patch]
  )

  const startPasskey = useCallback(() => {
    const id = next()
    last.current = { kind: "passkey" }
    patch({ auth: "passkey" })
    actionsRef.current.loginWithPasskey().then(
      (result) => done(result),
      (error) => methodFailed(id, error, null)
    )
  }, [done, methodFailed, next, patch])

  const startOAuth = useCallback(
    (provider: OAuthProvider) => {
      const id = next()
      last.current = { kind: "oauth", provider }
      patch({ auth: "oauth", provider })
      actionsRef.current.loginWithOAuth(provider).then(
        (result) => done(result),
        (error) => methodFailed(id, error, provider)
      )
    },
    [done, methodFailed, next, patch]
  )

  const openCode = useCallback(
    (request: EmailCodeRequest, step: "code" | "resent") => patch({ step, code: "", email: request.email, request, sending: false, formError: null, resendError: null, auth: "idle" }),
    [patch]
  )

  const loginSaved = useCallback(
    (account: SavedAccount) => {
      const id = next()
      last.current = { kind: "saved", account }
      if (account.method === "email") {
        patch({ sending: true, email: account.email ?? "" })
      } else if (account.method === "passkey") {
        patch({ auth: "passkey" })
      } else {
        patch({ auth: "oauth", provider: account.method })
      }
      actionsRef.current.loginAsSaved(account.id).then(
        (res) => {
          if (res.kind === "needsCode") {
            if (id === run.current) openCode(res.request, "code")
            return
          }
          done(res.result)
        },
        (error) => {
          if (id !== run.current) return
          if (account.method === "email") {
            patch({ sending: false, step: null, other: true, formError: EMAIL_FIELD_MESSAGES[codeOf(error)] ?? EMAIL_FIELD_MESSAGES.unavailable })
            return
          }
          methodFailed(id, error, account.method === "google" || account.method === "apple" ? account.method : null)
        }
      )
    },
    [done, methodFailed, next, openCode, patch]
  )

  // -- email code ------------------------------------------------------------------------------------------------------
  const sendCode = useCallback(
    (email: string) => {
      const id = next()
      const trimmed = email.trim()
      patch({ sending: true, formError: null, email: trimmed })
      actionsRef.current.requestEmailCode(trimmed).then(
        (request) => {
          if (id === run.current) openCode(request, "code")
        },
        (error) => {
          if (id !== run.current) return
          const code = codeOf(error)
          if (code === "invalid_input") {
            patch({ sending: false })
            focusEmail()
            return
          }
          patch({ sending: false, formError: EMAIL_FIELD_MESSAGES[code] ?? EMAIL_FIELD_MESSAGES.unavailable })
        }
      )
    },
    [focusEmail, next, openCode, patch]
  )

  /** "Continue": no "@" sends the focus back to the field. */
  const continueEmail = useCallback(
    (email: string) => {
      if (email.indexOf("@") < 1) {
        patch({ email })
        focusEmail()
        return
      }
      sendCode(email)
    },
    [focusEmail, patch, sendCode]
  )

  const verify = useCallback(
    (request: EmailCodeRequest, email: string, code: string) => {
      const id = next()
      patch({ step: "verifying", code, cstage: 1 })
      const onProgress = (p: SignUpProgress) => {
        if (id !== run.current) return
        if (p === "creating") patch({ step: "setup", cstage: 2 })
        else if (p === "ready") patch({ step: "setup", cstage: 3 })
      }
      actionsRef.current.verifyEmailCode({ otpId: request.otpId, email, code }, onProgress).then(
        (result) => done(result),
        (error) => {
          if (id !== run.current) return
          switch (codeOf(error)) {
            case "invalid_code":
              return patch({ step: "wrong" })
            case "expired_code":
              return patch({ step: "expired" })
            case "setup_failed":
              // Keep the stage where it broke: the board marks that step failed and leaves the later one as a grey dot.
              return setState((s) => ({ ...s, step: "setupFail" }))
            default:
              return patch({ step: "wrong" })
          }
        }
      )
    },
    [done, next, patch]
  )

  /** Typing in the code boxes. The sixth digit starts the check. */
  const setCode = useCallback(
    (value: string) => {
      const s = state
      if (!s.request || s.step === "verifying" || s.step === "setup") return
      if (value.length < 6) {
        patch({ code: value, step: s.step === "expired" ? "expired" : s.step === "resent" ? "resent" : "code", resendError: null })
        return
      }
      verify(s.request, s.email, value)
    },
    [patch, state, verify]
  )

  const resend = useCallback(() => {
    const email = state.email
    if (!email) return
    const id = next()
    patch({ sending: true, resendError: null })
    actionsRef.current.requestEmailCode(email).then(
      (request) => {
        if (id === run.current) openCode(request, "resent")
      },
      (error) => {
        if (id !== run.current) return
        // Stay on the code view with a red line. The old code may still work.
        patch({ sending: false, resendError: EMAIL_FIELD_MESSAGES[codeOf(error)] ?? EMAIL_FIELD_MESSAGES.unavailable })
      }
    )
  }, [next, openCode, patch, state.email])

  const setupRetry = useCallback(() => {
    if (state.request && state.code.length === 6) verify(state.request, state.email, state.code)
  }, [state.code, state.email, state.request, verify])

  // -- navigation inside the overlay ---------------------------------------------------------------------------------------
  /** "Cancel": stops the passkey prompt or the Google or Apple window. A passkey becomes "Passkey cancelled.". */
  const cancel = useCallback(() => {
    next()
    setState((s) => ({ ...s, auth: s.auth === "passkey" ? "cancelled" : "idle", sending: false }))
  }, [next])

  /** "Try again": the same method again. */
  const retry = useCallback(() => {
    const attempt = last.current
    if (!attempt) return startPasskey()
    if (attempt.kind === "passkey") return startPasskey()
    if (attempt.kind === "oauth") return startOAuth(attempt.provider)
    return loginSaved(attempt.account)
  }, [loginSaved, startOAuth, startPasskey])

  /** "Use email instead" and "Change": back to the form. */
  const backToForm = useCallback(() => {
    next()
    setState((s) => ({ ...s, auth: "idle", step: null, code: "", request: null, sending: false, other: true, formError: null, resendError: null }))
  }, [next])

  const toggleOther = useCallback(() => setState((s) => ({ ...s, other: !s.other, formError: null })), [])

  const setEmail = useCallback((email: string) => setState((s) => ({ ...s, email, formError: null })), [])

  // -- remove and undo -------------------------------------------------------------------------------------------------------
  const remove = useCallback(
    (account: SavedAccount) => {
      if (undoTimer.current) clearTimeout(undoTimer.current)
      patch({ removed: account })
      removeMutation.mutate(account.id)
      undoTimer.current = setTimeout(() => setState((s) => (s.removed?.id === account.id ? { ...s, removed: null } : s)), UNDO_MS)
    },
    [patch, removeMutation]
  )

  const undo = useCallback(() => {
    const account = state.removed
    if (!account) return
    if (undoTimer.current) clearTimeout(undoTimer.current)
    restoreMutation.mutate(account)
    patch({ removed: null })
  }, [patch, restoreMutation, state.removed])

  return {
    state,
    startPasskey,
    startOAuth,
    loginSaved,
    continueEmail,
    setCode,
    resend,
    setupRetry,
    cancel,
    retry,
    backToForm,
    toggleOther,
    setEmail,
    remove,
    undo,
  }
}

