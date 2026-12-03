"use client"

import { useState } from "react"
import { useWallets } from "@/providers/wallet-provider"
import { useTurnkey } from "@turnkey/react-wallet-kit"
import { Key, RectangleEllipsis } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

export default function ExportWalletDialog({
  children,
}: {
  children: React.ReactNode
}) {
  const { state } = useWallets()
  const { selectedWallet } = state
  const { handleExportWallet, handleExportPrivateKey } = useTurnkey()
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [selectedExportType, setSelectedExportType] = useState<"seed-phrase" | "private-key">("seed-phrase")

  const handleExportAction = async () => {
    if (!selectedWallet?.walletId) {
      return
    }

    // Close the selection dialog
    setIsDialogOpen(false)

    if (selectedExportType === "seed-phrase") {
      await handleExportWallet({ walletId: selectedWallet.walletId })
    } else {
      // For private key export, use the first account's key ID
      const accountId = selectedWallet.accounts?.[0]?.address
      if (accountId) {
        await handleExportPrivateKey({ privateKeyId: accountId })
      }
    }

    // Reset the selection for next time
    setSelectedExportType("seed-phrase")
  }

  return (
    <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Export Wallet</DialogTitle>
          <DialogDescription>
            Select what you want to export
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <RadioGroup
            value={selectedExportType}
            onValueChange={(value: "seed-phrase" | "private-key") => setSelectedExportType(value)}
            className="flex gap-4"
          >
            <div className="flex-1">
              <RadioGroupItem
                value="seed-phrase"
                id="seed-phrase"
                className="peer sr-only"
              />
              <Label
                htmlFor="seed-phrase"
                className="flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary"
              >
                <RectangleEllipsis className="mb-2 h-6 w-6" />
                Seed Phrase
              </Label>
            </div>
            <div className="flex-1">
              <RadioGroupItem
                value="private-key"
                id="private-key"
                className="peer sr-only"
              />
              <Label
                htmlFor="private-key"
                className="flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary"
              >
                <Key className="mb-2 h-6 w-6" />
                Private Key
              </Label>
            </div>
          </RadioGroup>
        </div>
        <Button
          onClick={handleExportAction}
          type="submit"
          className="w-full"
        >
          Continue
        </Button>
      </DialogContent>
    </Dialog>
  )
}
