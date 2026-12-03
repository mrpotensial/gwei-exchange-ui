"use client"

import { Suspense, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { useAuth } from "@/providers/auth-provider"
import { useTurnkey } from "@turnkey/react-wallet-kit"
import { Loader, Send } from "lucide-react"

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Icons } from "@/components/Icons"
import Image from "next/image"

function EmailAuthContent() {
  const searchParams = useSearchParams()
  const { completeEmailAuth } = useAuth()
  // TODO: v5.x migration - authIframeClient not available in v5.x
  const { user, session } = useTurnkey()
  const userEmail = searchParams.get("userEmail")
  const continueWith = searchParams.get("continueWith")
  const credentialBundle = searchParams.get("credentialBundle")

  useEffect(() => {
    // TODO: v5.x migration - email auth flow updated for v5.x
    if (userEmail && continueWith && credentialBundle) {
      completeEmailAuth({ userEmail, continueWith, credentialBundle })
    }
  }, [userEmail, continueWith, credentialBundle, completeEmailAuth])

  return (
    <main className="flex w-full flex-col items-center justify-center">
      <Card className="mx-auto h-full w-full sm:w-1/2">
        <CardHeader className="space-y-4 text-center">
          <Image
                      className="mx-auto p-1 md:p-0"
                      src="/favicon.svg"
                      alt="Logo"
                      width={72}
                      height={36}
                      priority
                    />
                    <div className="text-lg font-semibold text-white">GweiExchange</div>
          <CardTitle className="flex  items-center justify-center text-center">
            {credentialBundle ? (
              <div className="flex items-center gap-2">
                <Loader className="h-4 w-4 animate-spin text-muted-foreground" />
                <span className="text-base">Authenticating...</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-lg font-medium">
                Confirm your email
              </div>
            )}
          </CardTitle>
          {!credentialBundle && (
            <CardDescription className="text-center">
              Click the link sent to{" "}
              <span className="font-bold">{userEmail}</span> to sign in.
            </CardDescription>
          )}
        </CardHeader>
      </Card>
    </main>
  )
}

export default function EmailAuth() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <EmailAuthContent />
    </Suspense>
  )
}
