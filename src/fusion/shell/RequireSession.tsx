"use client"

import type { ReactNode } from "react"

import { useIdentity } from "../data"
import { GATES, Gate, type GateName, type GateProps } from "./Gate"

export interface RequireSessionProps {
  /** A gate from the boards (`portfolio`, `settings`, `faucet`) or your own. */
  gate: GateName | GateProps
  children: ReactNode
}

/**
 * Wraps a page that needs a session. A user with a session sees the children. A user without one (logged out or session
 * ended) sees the gate with "Log in or sign up". While the session loads it shows an empty page area, so the
 * logged-in page never flashes the gate.
 */
export function RequireSession({ gate, children }: RequireSessionProps) {
  const { status } = useIdentity()
  if (status === "loggedIn") return <>{children}</>
  if (status === "loading") return <div className="min-h-0 flex-1" aria-busy="true" />
  const props = typeof gate === "string" ? GATES[gate] : gate
  return <Gate {...props} />
}
