"use client"

import { useEffect, useState } from "react"
import { useTurnkey } from "@turnkey/react-wallet-kit"
import { ShieldCheck } from "lucide-react"

import { Authenticator } from "@/types/turnkey"
import { Skeleton } from "@/components/ui/skeleton"

import AddPasskey from "./AddPasskey"
import { PasskeyItem } from "./PasskeyItem"

export function Passkeys() {
  const { httpClient, user, session } = useTurnkey()

  const [authenticators, setAuthenticators] = useState<Authenticator[]>([])
  const [loading, setLoading] = useState<boolean>(true)

  useEffect(() => {
    // Read with the user's own session; the parent-org API key must never serve this (see docs/security)
    if (httpClient && user && session?.organizationId) {
      setLoading(true)
      httpClient
        .getAuthenticators({ userId: user.userId })
        .then(({ authenticators }) => setAuthenticators(authenticators))
        .catch((error) => console.error("Failed to load passkeys:", error))
        .finally(() => setLoading(false))
    }
  }, [httpClient, user, session])

  const removeAuthenticator = async (authenticatorId: string) => {
    if (!httpClient || !session?.organizationId) return
    const authenticatorResponse = await httpClient?.deleteAuthenticators({
      userId: `${user?.userId}`,
      authenticatorIds: [authenticatorId],
    })
    if (authenticatorResponse) {
      const nextAuthenticators = authenticators.filter(
        (authenticator) => authenticator.authenticatorId !== authenticatorId
      )
      setAuthenticators(nextAuthenticators)
    }
  }

  const onPasskeyAdded = async (authenticatorId: string) => {
    if (!httpClient || !session?.organizationId) return

    const { authenticator } = await httpClient.getAuthenticator({
      authenticatorId,
    })
    if (authenticator) {
      setAuthenticators((prev) => [...prev, authenticator])
    }
  }

  return (
    <div className="w-full space-y-3">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {loading ? "..." : `${authenticators.length} passkey${authenticators.length !== 1 ? "s" : ""}`}
        </span>
        <AddPasskey onPasskeyAdded={onPasskeyAdded} />
      </div>

      {/* Passkey list */}
      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-[56px] w-full rounded-xl" />
        </div>
      ) : authenticators.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border/50 py-6">
          <ShieldCheck className="h-8 w-8 text-muted-foreground/40" />
          <p className="text-xs text-muted-foreground">
            No passkeys yet. Add one for secure access.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {authenticators.map((authenticator) => (
            <PasskeyItem
              key={authenticator.authenticatorId}
              name={authenticator.authenticatorName}
              createdAt={
                new Date(parseInt(authenticator.createdAt.seconds) * 1000)
              }
              onRemove={() =>
                removeAuthenticator(authenticator.authenticatorId)
              }
              isRemovable={authenticators.length > 1}
            />
          ))}
        </div>
      )}
    </div>
  )
}
