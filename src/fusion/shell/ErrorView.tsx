"use client"

import type { ReactNode } from "react"

import { cn } from "../lib/cn"
import { openSearch } from "../state/overlays"
import { Button, GweiMark, IconAlertTriangle, IconSearch } from "../ui"

export type ErrorKind = "page" | "notfound" | "invalid" | "fatal"

export interface ErrorViewProps {
  kind: ErrorKind
  /** `invalid`: the address as typed in the URL. */
  address?: string
  /** "Try again". Next gives the `reset` function of an error boundary. */
  onRetry?: () => void
  /** The development error text. Shown under the body in a development build only. */
  detail?: string
  className?: string
}

function CompassIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </svg>
  )
}

const COPY: Record<ErrorKind, { title: string; body: string; icon: ReactNode }> = {
  page: { title: "This page hit an error", body: "Your funds and open orders are safe.", icon: <IconAlertTriangle size={24} /> },
  notfound: { title: "Page not found", body: "The link may be broken or the page has moved.", icon: <CompassIcon /> },
  invalid: { title: "Invalid token address", body: "Check the link, or search for the token by name.", icon: <IconSearch size={24} /> },
  fatal: { title: "Something went wrong", body: "Gwei hit an unexpected error. Your funds are safe.", icon: <IconAlertTriangle size={24} /> },
}

const BTN = "h-[52px] w-full text-fu-17 font-extrabold lg:h-10 lg:w-auto lg:text-fu-14 lg:font-bold"
const BTN_2 = "h-[52px] w-full text-fu-16 font-bold lg:h-10 lg:w-auto lg:px-5 lg:text-fu-14 lg:font-semibold"

/**
 * The four error pages (N-Global-Error): `page` (an error in a page), `notfound`, `invalid` (a token address that is not
 * valid) and `fatal` (the app shell failed: only the logo and the block). One amber button in each state. Plain anchors,
 * no router and no provider, so `global-error.tsx` can use it too.
 */
export function ErrorView({ kind, address, onRetry, detail, className }: ErrorViewProps) {
  const copy = COPY[kind]
  const markets = (primary: boolean) => (
    <Button asChild variant={primary ? "primary" : "secondary"} className={primary ? BTN : BTN_2}>
      <a href="/markets">Go to Markets</a>
    </Button>
  )
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      {kind === "fatal" && (
        <div className="mt-2 flex h-11 flex-none items-center gap-2 px-4 lg:mt-0 lg:h-16 lg:px-4">
          <GweiMark width={32} />
          <span className="text-[22px] font-extrabold leading-none tracking-[-0.02em] text-fu-text lg:text-[24px]">gwei</span>
        </div>
      )}
      <div className={cn("flex min-h-0 flex-1 items-center justify-center", kind === "fatal" ? "px-4 pb-[88px] lg:pb-24" : "pb-[108px] lg:px-2 lg:pb-16 lg:pt-2")}>
        <section
          role={kind === "fatal" || kind === "page" ? "alert" : undefined}
          aria-labelledby="err-title"
          className="flex w-full max-w-[440px] flex-col items-center gap-5 text-center max-lg:max-w-none"
        >
          <span aria-hidden="true" className="flex h-14 w-14 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
            {copy.icon}
          </span>
          <div className="flex flex-col items-center gap-2">
            <h1 id="err-title" className="m-0 text-[24px] font-bold leading-tight tracking-[-0.02em] lg:text-fu-28">
              {copy.title}
            </h1>
            {kind === "invalid" && address && (
              <span className="max-w-full break-all rounded-fu-block bg-fu-panel px-3 py-2 font-fu-mono text-fu-13 leading-5 text-fu-text">{address}</span>
            )}
            <p className="m-0 text-fu-15 leading-5 text-fu-text-2 lg:text-fu-14">{copy.body}</p>
            {detail && process.env.NODE_ENV !== "production" && (
              <p className="m-0 max-w-full break-all rounded-fu-block bg-fu-panel px-3 py-2 text-left font-fu-mono text-fu-12 leading-4 text-fu-text-2">{detail}</p>
            )}
          </div>
          <div className="flex w-full flex-col gap-2 lg:w-auto lg:flex-row lg:items-center">
            {kind === "page" && (
              <>
                <Button variant="primary" className={BTN} onClick={onRetry}>
                  Try again
                </Button>
                {markets(false)}
              </>
            )}
            {kind === "notfound" && markets(true)}
            {kind === "invalid" && (
              <>
                <Button variant="primary" className={BTN} onClick={() => openSearch()}>
                  Search tokens
                </Button>
                {markets(false)}
              </>
            )}
            {kind === "fatal" && (
              <>
                <Button variant="primary" className={BTN} onClick={onRetry}>
                  Try again
                </Button>
                <Button variant="secondary" className={BTN_2} onClick={() => window.location.reload()}>
                  Reload page
                </Button>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
