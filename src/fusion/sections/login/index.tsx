"use client"

/**
 * Login unit. The overlays (`LoginOverlay`, `WelcomeOverlay`) live in `./overlays` and are mounted by the shell.
 * This file holds the page: `/auth/return`, the screen after an OAuth redirect (Safari and mobile).
 */
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

import { isServiceError, useAuthActions, type OAuthProvider } from "../../data"
import { openLogin, overlays } from "../../state/overlays"
import { Button, GweiMark, Spinner } from "../../ui"
import { TextButton } from "./parts"

/** A circle with an exclamation mark: the error mark of the return screen (board N-Account-OAuth-Return). */
function IconAlertCircle() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5h.01" />
    </svg>
  )
}

export type ReturnMode = "signing" | "newUser" | "error"

const PROVIDER_NAME: Record<OAuthProvider, string> = { google: "Google", apple: "Apple" }

/** The screen itself: no data. Boards N-Account-OAuth-Return and N-Account-OAuth-Return-Mobile. */
export function ReturnView({ mode, provider, onRetry, onBack }: { mode: ReturnMode; provider: OAuthProvider | null; onRetry: () => void; onBack: () => void }) {
  // No provider: the page was opened with no sign-in pending. The error does not name one (no board; copy listed in the doc).
  const name = provider ? PROVIDER_NAME[provider] : null
  return (
    <main className="flex h-full min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="flex w-full max-w-[360px] flex-col items-center gap-6">
        <GweiMark width={56} />
        {mode !== "error" ? (
          <div role="status" aria-live="polite" className="flex flex-col items-center gap-6">
            <Spinner size={28} ring="rgba(245,245,247,0.2)" className="border-[3px]" />
            <div className="flex flex-col gap-2">
              <h1 className="m-0 text-fu-24 font-bold leading-8 tracking-[-0.02em] lg:text-fu-28 lg:leading-9">{mode === "signing" ? "Signing you in" : "Setting up your account"}</h1>
              <p className="m-0 text-fu-16 text-fu-text-2 lg:text-fu-15 lg:leading-[22px]">This takes a few seconds.</p>
            </div>
          </div>
        ) : (
          <div className="flex w-full flex-col items-center gap-6">
            <div className="flex flex-col items-center gap-2">
              <h1 className="m-0 text-fu-24 font-bold leading-8 tracking-[-0.02em] lg:text-fu-28 lg:leading-9">{name ? `${name} sign-in` : "Sign-in"} did not finish</h1>
              <p role="alert" className="m-0 flex items-start justify-center gap-2 text-left text-fu-16 text-fu-down lg:text-fu-15 lg:leading-[22px]">
                <span className="flex flex-none pt-0.5">
                  <IconAlertCircle />
                </span>
                <span>{name ? `Something went wrong with ${name}.` : "Something went wrong. Log in again."}</span>
              </p>
            </div>
            <div className="flex w-full flex-col items-center gap-2">
              <Button variant="primary" fullWidth className="h-[52px] px-7 text-fu-16 lg:h-12 lg:px-6" onClick={onRetry}>
                {name ? "Try again" : "Log in"}
              </Button>
              {name && (
                <TextButton className="text-fu-15" onClick={onBack}>
                  Back to log in
                </TextButton>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}

/** `/auth/return`: the screen after an OAuth redirect (Safari and mobile). */
export function AuthReturnPage() {
  const router = useRouter()
  const { completeRedirect, consumeReturnTo, loginWithOAuth } = useAuthActions()
  const [mode, setMode] = useState<ReturnMode>("signing")
  const [provider, setProvider] = useState<OAuthProvider | null>("google")
  const started = useRef(false)
  const attempt = useRef(0)
  const api = useRef({ completeRedirect, consumeReturnTo, loginWithOAuth })
  api.current = { completeRedirect, consumeReturnTo, loginWithOAuth }

  const finish = useCallback(
    async (isNewUser: boolean) => {
      const returnTo = await api.current.consumeReturnTo()
      router.replace(isNewUser ? "/markets" : returnTo && returnTo.startsWith("/") ? returnTo : "/markets")
      if (isNewUser) overlays.open("welcome", { isNewUser: true })
    },
    [router]
  )

  const check = useCallback(() => {
    const id = ++attempt.current
    setMode("signing")
    api.current.completeRedirect(() => id === attempt.current && setMode("newUser")).then(
      (result) => void finish(result.isNewUser),
      (error) => {
        if (id !== attempt.current) return
        const named = isServiceError(error) ? error.detail?.provider : undefined
        setProvider(named === "google" || named === "apple" ? named : null)
        setMode("error")
      }
    )
  }, [finish])

  useEffect(() => {
    // The provider finishes the redirect once. A second run (development double mount) would find nothing to finish.
    if (started.current) return
    started.current = true
    check()
  }, [check])

  /** "Try again": start the same sign-in again. Safari goes through the redirect once more. */
  const onRetry = useCallback(() => {
    if (!provider) {
      // Nothing to repeat: open the login overlay on Markets.
      router.replace("/markets")
      openLogin({})
      return
    }
    const id = ++attempt.current
    setMode("signing")
    api.current.loginWithOAuth(provider, { returnTo: "/markets" }).then(
      (result) => void finish(result.isNewUser),
      () => id === attempt.current && setMode("error")
    )
  }, [finish, provider, router])

  const onBack = useCallback(() => {
    router.replace("/markets")
    openLogin({})
  }, [router])

  return <ReturnView mode={mode} provider={provider} onRetry={onRetry} onBack={onBack} />
}
