"use client"

import { observer } from "mobx-react-lite"
import { Copy, Bookmark, RefreshCw, Settings, Send, Download, Upload, ArrowDownToLine } from "lucide-react"
import { toast } from "sonner"
import { useWallets } from "@/providers/wallet-provider"
import { truncateAddress } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useQueryClient } from "@tanstack/react-query"

import TransferDialog from "./TransferDialog"
import ExportWalletDialog from "./ExportWallet"
import ImportWalletDialog from "./ImportWallet"

const WalletAddressBar = observer(() => {
  const { state } = useWallets()
  const { selectedAccount } = state
  const queryClient = useQueryClient()

  const handleCopyAddress = () => {
    if (selectedAccount?.address) {
      navigator.clipboard.writeText(selectedAccount.address)
      toast.success("Address copied to clipboard")
    }
  }

  const handleRefresh = () => {
    // Invalidate all balance queries to force refresh
    queryClient.invalidateQueries({ queryKey: ['balances'] })
    toast.success("Refreshing portfolio data...")
  }

  // Generate avatar initials from address
  const avatarInitials = selectedAccount?.address
    ? selectedAccount.address.slice(2, 4).toUpperCase()
    : "??"

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      {/* Left: Avatar and Address */}
      <div className="flex items-center gap-3">
        {/* Avatar */}
        <div className="flex items-center justify-center h-10 w-10 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 text-black font-bold text-sm">
          {avatarInitials}
        </div>

        {/* Address and Actions */}
        <div className="flex items-center gap-2">
          <span className="font-medium">
            {selectedAccount?.address
              ? truncateAddress(selectedAccount.address)
              : "Not connected"}
          </span>

          {selectedAccount?.address && (
            <>
              <button
                onClick={handleCopyAddress}
                className="p-1.5 rounded-md hover:bg-white/10 transition-colors text-muted-foreground hover:text-white"
                title="Copy address"
              >
                <Copy className="h-4 w-4" />
              </button>
              <button
                className="p-1.5 rounded-md hover:bg-white/10 transition-colors text-muted-foreground hover:text-white"
                title="Bookmark"
              >
                <Bookmark className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Right: Action Buttons */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Transfer (Send/Receive) */}
        <TransferDialog />

        {/* Import Wallet */}
        <ImportWalletDialog>
          <Button variant="outline" size="sm" className="gap-2">
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Import</span>
          </Button>
        </ImportWalletDialog>

        {/* Export Wallet */}
        <ExportWalletDialog>
          <Button variant="outline" size="sm" className="gap-2">
            <Upload className="h-4 w-4" />
            <span className="hidden sm:inline">Export</span>
          </Button>
        </ExportWalletDialog>

        {/* Refresh */}
        <Button
          variant="ghost"
          size="icon"
          onClick={handleRefresh}
          className="rounded-full hover:bg-white/10"
          title="Refresh"
        >
          <RefreshCw className="h-4 w-4" />
        </Button>

        {/* Settings */}
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full hover:bg-white/10"
          title="Settings"
        >
          <Settings className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
})

export default WalletAddressBar
