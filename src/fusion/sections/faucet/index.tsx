"use client"

/**
 * `/faucet`: test tokens. Boards: G-Faucet, N-Account-Faucet-Mobile, N-Global-LoggedOut-Faucet, N-Global-LoggedOut-Faucet-Mobile.
 * Read `docs/frontend/15-faucet.md`.
 *
 * The page gates itself: a user with no session sees `FaucetGate` ("Log in to claim test tokens"). It behaves like
 * `RequireSession` with the gate `faucet`, with its own mobile layout. The page shows the not found view when the faucet flag is off.
 * Both layouts mount and CSS picks one at 1024px; one controller feeds both.
 */
import { useEffect, useState } from "react"

import { useFaucetAvailability, useIdentity } from "@/fusion/data"
import { ErrorView } from "@/fusion/shell/ErrorView"

import { FaucetDesktop } from "./desktop"
import { FaucetGate } from "./gate"
import { FaucetMobile } from "./mobile"
import { useFaucet } from "./use-faucet"

/** `/faucet`. The route file calls `notFound()` when the flag is off; this covers a flag that is off in the browser only. */
export function FaucetPage() {
  const { status } = useIdentity()
  const { enabled } = useFaucetAvailability()
  // The flag can differ between the server and the browser (a development override lives in the browser only).
  // The not found view waits for the first browser render, so the first paint matches the server.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!enabled) return mounted ? <ErrorView kind="notfound" /> : <div className="min-h-0 flex-1" aria-busy="true" />
  if (status === "loggedIn") return <FaucetContent />
  // While the session loads the page area stays empty, so the gate does not flash for a user who has a session.
  if (status === "loading") return <div className="min-h-0 flex-1" aria-busy="true"><h1 className="sr-only">Test token faucet</h1></div>
  return <FaucetGate />
}

function FaucetContent() {
  const f = useFaucet()
  return (
    <>
      <h1 className="sr-only">Test token faucet</h1>
      <FaucetDesktop f={f} />
      <FaucetMobile f={f} />
    </>
  )
}
