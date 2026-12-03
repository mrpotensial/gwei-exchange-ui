"use client"

/**
 * Login and Welcome overlays. The shell mounts them through `src/fusion/shell/OverlayHost.tsx`:
 *   openLogin({ reason, expired, returnTo, savedAccountId })   "Log in or sign up", "Welcome back", "Your session ended."
 *   overlays.open("welcome", { isNewUser })                    "Your account is ready", then Markets and the toast "Wallet ready"
 * Desktop (1024px and wider): a 440px dialog. Mobile: a bottom sheet. Boards: 09-account.md and 10-global.md.
 */
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import {
  useActiveWallet,
  useAddPasskey,
  useAuthOnline,
  useSavedAccounts,
  useSession,
  usePasskeySupported,
  type LoginResult,
} from "../../data"
import { shortAddress } from "../../lib/format"
import { openDeposit, overlays, type LoginOverlayProps, type WelcomeOverlayProps } from "../../state/overlays"
import { Button, IconCheck, IconCopy, Skeleton, copyText, toast } from "../../ui"
import { OverlayFrame } from "./frame"
import { LoginView } from "./LoginView"
import { IconKey, Note } from "./parts"

/**
 * Board rule (N-Global-LoggedOut, G-Login): while the login overlay is open, every amber primary button of the page behind
 * it turns into the disabled-primary look (`--chip` fill, `--text-2` label), so "Log in as <name>" is the only amber button.
 * One rule for all pages: it matches the primary Button fill and skips anything inside the overlay layer.
 * `html[data-login-open]` is also set so a page can read the state in CSS. (Move the rule to fusion.css when the
 * foundation takes it.)
 */
const BEHIND_CSS = `html[data-login-open] .fusion-root :is(button, a).bg-fu-amber:not(.fusion-layer *){background-color:var(--chip)!important;color:var(--text-2)!important;cursor:default!important}`

function useGreyPrimariesBehind() {
  useEffect(() => {
    const style = document.createElement("style")
    style.setAttribute("data-fusion-login-open", "")
    style.textContent = BEHIND_CSS
    document.head.appendChild(style)
    document.documentElement.setAttribute("data-login-open", "")
    return () => {
      style.remove()
      document.documentElement.removeAttribute("data-login-open")
    }
  }, [])
}

/** Login and "Welcome back" (`overlays.open("login", { reason, expired, returnTo, savedAccountId })`). */
export function LoginOverlay({ reason, expired, returnTo, savedAccountId }: LoginOverlayProps) {
  const router = useRouter()
  const savedQuery = useSavedAccounts()
  const online = useAuthOnline()
  useGreyPrimariesBehind()
  const isExpired = !!expired || reason === "expired"
  // The shell opens the one-account dialog when a session ends (reason "expired"). `expired` alone keeps the Return layout.
  const sessionEnded = reason === "expired"

  const saved = useMemo(() => {
    const list = savedQuery.data ?? []
    if (!savedAccountId) return list
    const hit = list.find((a) => a.id === savedAccountId)
    return hit ? [hit, ...list.filter((a) => a.id !== savedAccountId)] : list
  }, [savedAccountId, savedQuery.data])

  const onClose = useCallback(() => overlays.close("login"), [])
  const onLoggedIn = useCallback(
    (result: LoginResult) => {
      overlays.close("login")
      if (result.isNewUser) {
        overlays.open("welcome", { isNewUser: true })
        return
      }
      if (returnTo) router.push(returnTo)
    },
    [returnTo, router]
  )

  if (savedQuery.isPending) return null
  return <LoginView saved={saved} offline={!online} expired={isExpired} sessionEnded={sessionEnded} onClose={onClose} onLoggedIn={onLoggedIn} />
}

/** Welcome after the first login (`overlays.open("welcome", { isNewUser })`). */
export function WelcomeOverlay({ isNewUser = true }: WelcomeOverlayProps) {
  const router = useRouter()
  const session = useSession()
  const wallet = useActiveWallet()
  const supported = usePasskeySupported()
  const addPasskey = useAddPasskey()
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current)
    },
    []
  )

  const email = session.data?.email ?? null
  const who = email ?? session.data?.displayName ?? null
  const address = wallet.data?.address ?? null
  const passkeyAdded = addPasskey.isSuccess
  // Reserve both lines while the reads run, so the dialog does not jump when the data arrives.
  const subLine = session.isPending ? <Skeleton w={176} h={10} faint /> : who ? `Logged in as ${who}.` : null

  const onCopy = async () => {
    if (!address) return
    if (!(await copyText(address))) return
    setCopied(true)
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopied(false), 1600)
  }

  const onContinue = () => {
    overlays.close("welcome")
    router.push("/markets")
    if (isNewUser) {
      toast.success({
        id: "wallet-ready",
        title: "Wallet ready",
        line: "Deposit to start trading.",
        actions: [{ label: "Deposit", variant: "button", onClick: () => openDeposit() }],
        duration: 6000,
        dismissible: true,
        // N-Account-Welcome: the line and "Deposit" on two rows, no countdown bar. N-Account-Welcome-Mobile: "Deposit" in the row.
        layout: "stacked",
        mobileActions: "aside",
        countdown: false,
      })
    }
  }

  const chip =
    "inline-flex h-11 flex-none items-center gap-2 rounded-fu-pill border-0 bg-fu-chip pl-3 pr-4 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover cursor-pointer"

  return (
    <OverlayFrame title="Your account is ready" sub={subLine} onClose={onContinue} gap={20} mobileTitle={24}>
      <div className="flex items-center justify-between gap-3 rounded-fu-block py-3 pl-4 pr-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-fu-13 font-semibold text-fu-text-2">Your wallet address</span>
          <span className="flex h-6 items-center text-fu-16 font-semibold">
            {address ? shortAddress(address, 6, 4) : wallet.isPending ? <Skeleton w={132} h={12} /> : "-"}
          </span>
        </div>
        <button type="button" aria-label="Copy wallet address" className={chip} disabled={!address} onClick={onCopy}>
          {copied ? <IconCheck size={18} /> : <IconCopy size={18} />}
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      {supported.data !== false && (
        <div className="flex min-h-[68px] items-center justify-between gap-3 rounded-fu-block py-3 pl-4 pr-3">
          {passkeyAdded ? (
            <span role="status" className="flex items-center gap-2 text-fu-14 font-semibold text-fu-text">
              <span className="flex flex-none">
                <IconCheck size={18} />
              </span>
              Passkey added.
            </span>
          ) : addPasskey.isError ? (
            <>
              <Note tone="error">Passkey not added. Try again.</Note>
              <Button variant="secondary" size="lg" className="pl-3" onClick={() => addPasskey.mutate({ name: "This device" })}>
                <IconKey size={18} />
                Add a passkey
              </Button>
            </>
          ) : (
            <>
              <span className="min-w-0 text-fu-14 text-fu-text-2">One-tap login next time.</span>
              <Button variant="secondary" size="lg" className="pl-3 text-fu-14 font-semibold" loading={addPasskey.isPending} onClick={() => addPasskey.mutate({ name: "This device" })}>
                {!addPasskey.isPending && <IconKey size={18} />}
                Add a passkey
              </Button>
            </>
          )}
        </div>
      )}
      <Button variant="primary" size="2xl" fullWidth onClick={onContinue}>
        Continue
      </Button>
    </OverlayFrame>
  )
}
