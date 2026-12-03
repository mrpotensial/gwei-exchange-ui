"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useWallets } from "@/providers/wallet-provider"
import {
  ArrowLeft,
  Mail,
  KeyRound,
  Globe,
  Link2,
  Copy,
  Check,
  User,
  Wallet,
  ChevronRight,
} from "lucide-react"
import { useLocalStorage } from "usehooks-ts"
import { useTurnkey } from "@turnkey/react-wallet-kit"
import { toast } from "sonner"

import { PreferredWallet, Wallet as WalletType } from "@/types/turnkey"
import { PREFERRED_WALLET_KEY } from "@/lib/constants"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Passkeys } from "@/components/Passkeys"
import { ConnectedAccounts } from "@/components/ConnectedAccounts"
import NetworkSwitcher from "@/components/NetworkSwitcher"
import LoginRequired from "@/components/LoginRequired"
import { cn } from "@/lib/utils"

export default function Settings() {
  const router = useRouter()
  const { user, session } = useTurnkey()
  const [preferredWalletSetting, setPreferredWalletSetting] =
    useLocalStorage<PreferredWallet>(PREFERRED_WALLET_KEY, {
      userId: "",
      walletId: "",
    })
  const { state } = useWallets()
  const [preferredWallet, setPreferredWallet] = useState<
    WalletType | undefined
  >()
  const [copiedField, setCopiedField] = useState<string | null>(null)

  useEffect(() => {
    if (state.wallets.length > 0) {
      const wallet = state.wallets.find(
        (wallet) => wallet.walletId === preferredWalletSetting.walletId
      )
      if (wallet) {
        setPreferredWallet(wallet)
      }
    }
  }, [state.wallets, preferredWalletSetting])

  const walletAddress = preferredWallet?.accounts?.[0]?.address

  // Derive display name: prefer userName, fallback to email prefix
  const displayName = (() => {
    const name = user?.userName
    // Skip generic Turnkey default names
    if (name && name !== "Gwei Exchange User" && !name.startsWith("Sub Org")) {
      return name
    }
    if (user?.userEmail) {
      return user.userEmail.split("@")[0]
    }
    return name || "User"
  })()

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text)
    setCopiedField(field)
    toast.success("Copied to clipboard")
    setTimeout(() => setCopiedField(null), 2000)
  }

  return (
    <LoginRequired
      className="min-h-[75vh]"
      title="Sign in to access settings"
      description="Please log in to manage your account settings and security options."
    >
      <main className="px-3 py-4 sm:px-6 md:px-8 lg:py-8">
        <div className="mx-auto w-full max-w-lg space-y-4">
          {/* Header */}
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-lg"
              onClick={() => router.push("/portfolio")}
            >
              <ArrowLeft strokeWidth={2.5} className="h-4 w-4" />
            </Button>
            <h1 className="text-lg font-semibold sm:text-xl">Settings</h1>
          </div>

          {/* Profile Card */}
          <div className="rounded-xl border border-border/50 bg-card2 p-4">
            <div className="flex items-center gap-3">
              {/* Avatar */}
              <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600">
                <User className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-sm font-semibold">
                  {displayName}
                </h2>
                <p className="truncate text-xs text-muted-foreground">
                  {user?.userEmail || "No email set"}
                </p>
              </div>
            </div>

            {/* Wallet Address */}
            {walletAddress && (
              <>
                <Separator className="my-3 bg-border/30" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="font-mono text-xs text-muted-foreground">
                      {walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => copyToClipboard(walletAddress, "wallet")}
                  >
                    {copiedField === "wallet" ? (
                      <Check className="mr-1 h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="mr-1 h-3 w-3" />
                    )}
                    {copiedField === "wallet" ? "Copied" : "Copy"}
                  </Button>
                </div>
              </>
            )}
          </div>

          {/* Linked Accounts */}
          <section>
            <SectionHeader icon={Link2} title="Linked Accounts" />
            <div className="mt-2 rounded-xl border border-border/50 bg-card2 p-3 sm:p-4">
              <ConnectedAccounts />
            </div>
          </section>

          {/* Security / Passkeys */}
          <section>
            <SectionHeader icon={KeyRound} title="Security" />
            <div className="mt-2 rounded-xl border border-border/50 bg-card2 p-3 sm:p-4">
              <Passkeys />
            </div>
          </section>

          {/* Network */}
          <section>
            <SectionHeader icon={Globe} title="Network" />
            <div className="mt-2 rounded-xl border border-border/50 bg-card2 p-3 sm:p-4">
              <NetworkSwitcher variant="settings" />
            </div>
          </section>

          {/* Footer spacer for mobile nav */}
          <div className="h-4" />
        </div>
      </main>
    </LoginRequired>
  )
}

function SectionHeader({
  icon: Icon,
  title,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
}) {
  return (
    <div className="flex items-center gap-2 px-1">
      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
    </div>
  )
}
