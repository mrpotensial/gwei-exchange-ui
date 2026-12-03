"use client"

import React, { useEffect, useState } from "react"
import { useTransactions } from "@/providers/transactions-provider"
import { useWallets } from "@/providers/wallet-provider"
import { useTurnkey } from "@turnkey/react-wallet-kit"
import { ChevronRight, CopyIcon } from "lucide-react"
import { useMediaQuery } from "usehooks-ts"
import { formatEther, getAddress, parseEther, TransactionRequest } from "viem"

import { showTransactionToast } from "@/lib/toast"
import { getPublicClient, getTurnkeyWalletClient } from "@/lib/web3"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import AddLiquidityTransaction from "@/components/AddLiquidity"
import { RecipientAddressInput } from "@/components/RecipientAddress"
import { Label } from "@/components/ui/label"
import { ValueInput } from "@/components/ValueInput"

type AddLiquidityAction = "add" | "view" // Changing 'send' to 'add' for adding liquidity

export default function AddLiquidityDialog() {
  const { state } = useWallets()
  const { selectedAccount } = state
  const { user, httpClient, session } = useTurnkey()
  const { addPendingTransaction } = useTransactions()
  const isDesktop = useMediaQuery("(min-width: 564px)")

  const [isOpen, setIsOpen] = useState(false)
  const [selectedAction, setSelectedAction] =
    useState<AddLiquidityAction>("add")
  const [tokenAmount, setTokenAmount] = useState("")
  const [currentView, setCurrentView] = useState<"add" | "viewTransaction">(
    "add"
  )
  const [amountUSD, setAmountUSD] = useState("0")
  const [liquidityPoolAddress, setLiquidityPoolAddress] = useState("")
  const [transactionRequest, setTransactionRequest] =
    useState<TransactionRequest | null>(null)
  const [isValid, setIsValid] = useState(false)

  const [walletClient, setWalletClient] = useState<Awaited<
    ReturnType<typeof getTurnkeyWalletClient>
  > | null>(null)

  useEffect(() => {
    const initializeWalletClient = async () => {
      if (!selectedAccount) return
      if (!httpClient || !session?.organizationId) return

      const client = await getTurnkeyWalletClient(
        httpClient as any,
        selectedAccount.address
      )
      setWalletClient(client)
    }
    initializeWalletClient()
  }, [selectedAccount, httpClient, session])

  useEffect(() => {
    if (tokenAmount && selectedAccount?.balance) {
      const tokenAmountWei = parseEther(tokenAmount)
      const valid =
        tokenAmountWei > 0 && tokenAmountWei < selectedAccount.balance
      setIsValid(valid)
    }
  }, [tokenAmount, selectedAccount])

  const handlePreviewAddLiquidity = async () => {
    if (!selectedAccount || !walletClient || !liquidityPoolAddress) return
    // Prepare the transaction request to calculate the gas fees for adding liquidity
    const transaction = await walletClient.prepareTransactionRequest({
      to: getAddress(liquidityPoolAddress),
      value: parseEther(tokenAmount), // Assuming adding ETH as liquidity
    })
    setTransactionRequest(transaction)
    setCurrentView("viewTransaction")
  }

  const handleAddLiquidityTransaction = async (
    transactionRequest: TransactionRequest
  ) => {
    if (!selectedAccount || !walletClient) return
    try {
      const publicClient = getPublicClient()
      setIsOpen(false)
      const hash = await walletClient.sendTransaction(transactionRequest)
      addPendingTransaction({ hash, ...transactionRequest })
      const toastId = showTransactionToast({
        hash,
        title: "Adding liquidity...",
        description: "View your transaction on explorer",
        type: "loading",
      })
      await publicClient.waitForTransactionReceipt({ hash })
      showTransactionToast({
        id: toastId,
        hash,
        title: "Liquidity added! 🎉",
        description: `Liquidity added to pool at ${liquidityPoolAddress}`,
        type: "success",
      })
    } catch (error) {
      console.error("Error adding liquidity:", error)
      showTransactionToast({
        title: "Error adding liquidity",
        description: "Please try again",
        type: "error",
      })
    }
  }

  const handleBackToAddTab = () => {
    setCurrentView("add")
  }

  const resetState = () => {
    setCurrentView("add")
    setTokenAmount("")
    setAmountUSD("0")
    setTransactionRequest(null)
    setLiquidityPoolAddress("")
  }

  useEffect(() => {
    if (!isOpen) {
      resetState()
    }
  }, [isOpen, currentView])

  const AddTab = () => {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <div className="relative flex items-baseline text-7xl font-light">
            <ValueInput
              value={tokenAmount}
              onValueChange={setTokenAmount}
              className="text-7xl"
              label="Token Amount"
            />
          </div>

          <div className="text-lg  text-muted-foreground">~${amountUSD}</div>
        </div>

        <div className="flex items-center">
          <div className="font-semibold">Add Liquidity</div>
          <div className="text-sm">Liquidity Pool (e.g., ETH/DAI)</div>
        </div>

        <div className="flex items-center rounded-lg bg-muted p-2  sm:p-4">
          <RecipientAddressInput
            initialAddress={liquidityPoolAddress}
            onAddressChange={setLiquidityPoolAddress}
          />
        </div>

        <Button
          disabled={isValid}
          className="w-full"
          onClick={handlePreviewAddLiquidity}
        >
          Preview Add Liquidity
          <ChevronRight className="ml-2" size={20} />
        </Button>
      </div>
    )
  }

  const AddLiquidityContent = () => (
    <Card className="w-full border-0  shadow-none">
      <CardContent className="p-4">
        {currentView === "add" && (
          <Tabs defaultValue={selectedAction} className="w-full">
            <TabsList className="mb-6 grid w-full grid-cols-2 ">
              <TabsTrigger value="add">Add Liquidity</TabsTrigger>
            </TabsList>
            <TabsContent value="add">
              <AddTab />
            </TabsContent>
          </Tabs>
        )}
        {currentView === "viewTransaction" && transactionRequest && (
          <AddLiquidityTransaction
            tokenA="ETH"
            tokenB="DAI"
            amountA="1.0"
            amountB="2000.0"
            amountUSD="3000.00"
            ethPrice={1600}
            network="Ethereum"
            transaction={transactionRequest}
            onAddLiquidity={handleAddLiquidityTransaction}
            onBack={handleBackToAddTab}
          />
        )}
      </CardContent>
    </Card>
  )

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button onClick={() => setSelectedAction("add")} variant="secondary">
          Add Liquidity
        </Button>
      </DialogTrigger>
      <DialogContent className="p-4 sm:max-w-[480px]">
        <DialogTitle className="sr-only">Add Liquidity</DialogTitle>
        <DialogDescription className="sr-only">
          Add liquidity to your pool
        </DialogDescription>
        <AddLiquidityContent />
      </DialogContent>
    </Dialog>
  )
}
