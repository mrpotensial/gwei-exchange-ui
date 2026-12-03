"use client"

import { useMemo } from "react"
import { useWallets } from "@/providers/wallet-provider"
import { formatEther } from "viem"
import { observer } from "mobx-react-lite"

import { truncateAddress } from "@/lib/utils"
import { useTokenPrice } from "@/hooks/use-token-price"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { Icons } from "@/components/Icons"
import { networks } from "@/config/network"
import networkStore from "@/stores/networkStore"

const Assets = observer(() => {
  const { state } = useWallets()
  const { ethPrice } = useTokenPrice()
  const { selectedAccount } = state

  // Get current network from store
  const currentNetwork = networkStore.currentNetwork
  const networkConfig = networks[currentNetwork]
  const NetworkIcon = Icons[currentNetwork] || Icons["monad-testnet"]

  // Memoize the balance calculation
  const amount = useMemo(() => {
    return selectedAccount?.balance
      ? parseFloat(
          Number(formatEther(selectedAccount?.balance ?? BigInt(0))).toFixed(8)
        ).toString()
      : "0"
  }, [selectedAccount?.balance])

  // Memoize the value calculation
  const valueInUSD = useMemo(() => {
    return (
      Number(formatEther(selectedAccount?.balance ?? BigInt(0))) *
      (ethPrice || 0)
    ).toFixed(2)
  }, [selectedAccount?.balance, ethPrice])

  return (
    <Card className="col-span-12 sm:col-span-6">
      <CardHeader>
        <CardTitle className="text-lg sm:text-2xl">Assets</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow className="">
              <TableHead>Asset</TableHead>
              <TableHead className="hidden sm:table-cell">Address</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead className="hidden sm:table-cell">
                Value (USD)
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="p-2 font-medium sm:p-4">
                <div className="flex items-center space-x-2 text-xs sm:text-sm">
                  <NetworkIcon className="h-6 w-6" />
                  <span>{networkConfig.displayName}</span>
                </div>
              </TableCell>
              <TableCell className="hidden font-mono text-xs sm:table-cell">
                {selectedAccount?.address &&
                  truncateAddress(selectedAccount?.address)}
              </TableCell>
              <TableCell className="hidden sm:table-cell">{amount}</TableCell>
              <TableCell className="hidden sm:table-cell">
                ${valueInUSD}
              </TableCell>
              <TableCell className="p-2 sm:hidden">
                <div className="font-medium">
                  {amount}
                  <span className="ml-1 text-xs text-muted-foreground">{networkConfig.unit}</span>
                </div>
                <div className=" text-sm text-muted-foreground">
                  ${valueInUSD}
                </div>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
})

export default Assets
