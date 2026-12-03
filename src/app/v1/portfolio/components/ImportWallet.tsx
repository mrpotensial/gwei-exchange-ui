"use client"

import { useState } from "react"
import { useTurnkey } from "@turnkey/react-wallet-kit"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

export default function ImportWalletDialog({
  children,
}: {
  children: React.ReactNode
}) {
  const { handleImportWallet: handleImport } = useTurnkey()
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const handleImportWallet = async () => {
    // Close the dialog
    setIsDialogOpen(false)

    // Trigger the v5.x handleImport which opens its own modal
    await handleImport()
  }

  return (
    <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Import Wallet</DialogTitle>
          <DialogDescription>
            Import an existing wallet or private key
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-4">
          <p className="text-sm text-muted-foreground">
            Click continue to open the import dialog where you can paste your seed phrase or private key.
          </p>
          <Button
            onClick={handleImportWallet}
            type="submit"
            className="w-full"
          >
            Continue
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
