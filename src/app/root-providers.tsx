"use client"

import { TurnkeyProvider } from "@turnkey/react-wallet-kit"
import type { ReactNode } from "react"

import { turnkeyConfig } from "@/config/turnkey"
import { recordAuthenticationResult } from "@/fusion/data/chain/turnkey"
import { QueryProvider } from "@/providers/query-provider"
import { WebSocketProvider } from "@/providers/websocket-provider"

/**
 * Providers that Fusion and version 1 share, in this order: query client, Turnkey, the single WebSocket connection.
 * A client component, because the Turnkey callbacks are functions.
 */
export function RootProviders({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <TurnkeyProvider
        config={turnkeyConfig}
        callbacks={{
          onSessionExpired: () => {
            console.log("Turnkey session expired. Please log in again.")
          },
          // Remember LOGIN or SIGNUP so the OAuth return screen knows a new user for sure (05-turnkey.md).
          onAuthenticationSuccess: ({ action, method }) => {
            recordAuthenticationResult({
              action: action === "SIGNUP" ? "SIGNUP" : "LOGIN",
              method: method as "otp" | "passkey" | "wallet" | "oauth",
            })
          },
        }}
      >
        <WebSocketProvider>{children}</WebSocketProvider>
      </TurnkeyProvider>
    </QueryProvider>
  )
}
