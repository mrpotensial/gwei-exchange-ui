"use client"

/**
 * The logged-out Faucet page. Boards: N-Global-LoggedOut-Faucet (desktop) and N-Global-LoggedOut-Faucet-Mobile.
 * Desktop uses the shared `Gate`. The mobile board puts the back link "Lend" on its own row above the title, which the
 * shared gate does not do, so the mobile layout lives here. Same copy, same button.
 */
import Link from "next/link"

import { Gate, GATES } from "@/fusion/shell/Gate"
import { openLogin } from "@/fusion/state/overlays"
import { Button, IconChevronLeft } from "@/fusion/ui"

function DropGlyph() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5c3.5 4.2 6 7.6 6 10.5a6 6 0 0 1-12 0c0-2.9 2.5-6.3 6-10.5z" />
    </svg>
  )
}

export function FaucetGate() {
  const gate = GATES.faucet
  return (
    <>
      <h1 className="sr-only">{gate.title}</h1>
      <div className="hidden min-h-0 flex-1 flex-col lg:flex">
        <Gate {...gate} showPageHeading={false} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col lg:hidden">
        <header className="flex h-11 flex-none items-center">
          <Link
            href={gate.back.href}
            aria-label={`Back to ${gate.back.label}`}
            className="flex h-11 items-center gap-1 rounded-fu-pill bg-fu-chip pl-2 pr-4 text-fu-15 font-semibold text-fu-text hover:bg-fu-hover"
          >
            <IconChevronLeft size={20} />
            {gate.back.label}
          </Link>
        </header>
        <p className="m-0 mt-4 flex-none text-fu-28 font-bold" aria-hidden="true">{gate.title}</p>
        <section aria-labelledby="faucet-gate-title" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-2 pb-[94px] text-center">
          <span aria-hidden="true" className="flex h-14 w-14 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
            <DropGlyph />
          </span>
          <div className="flex flex-col gap-2">
            <h2 id="faucet-gate-title" className="m-0 text-fu-22 font-bold">
              {gate.heading}
            </h2>
            <p className="m-0 text-fu-15 text-fu-text-2">{gate.description}</p>
          </div>
          <Button variant="primary" size="2xl" fullWidth className="text-fu-17 font-extrabold" onClick={() => openLogin({ reason: "gate" })}>
            Log in or sign up
          </Button>
        </section>
      </div>
    </>
  )
}
