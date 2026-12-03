"use client"

import { useEffect, useState } from "react"

import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const BalanceArea: React.FC = () => {
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setTimeout(() => setLoading(false), 500) // Simulate loading delay
  }, [])

  return (
    <section>
      <div className="rounded-lg bg-card2 p-1 md:p-4">
        <Tabs defaultValue="balances">
          <div className="text-xs md:mb-4 md:text-sm">
            <ScrollArea className="w-full md:w-auto">
              <TabsList className="flex w-max bg-card2">
                <TabsTrigger value="balances">Balances</TabsTrigger>
                <TabsTrigger value="positions">Positions</TabsTrigger>
                <TabsTrigger value="borrows">Borrows</TabsTrigger>
                {/* <TabsTrigger value="position-history">
                  Position History
                </TabsTrigger> */}
              </TabsList>
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
          </div>

          <TabsContent value="balances">
            {loading ? (
              <SkeletonLoader />
            ) : (
              <BalanceTableContent data={balancesData} />
            )}
          </TabsContent>
          <TabsContent value="positions">
            {loading ? (
              <SkeletonLoader />
            ) : (
              <BalanceTableContent data={positionsData} />
            )}
          </TabsContent>
          <TabsContent value="borrows">
            {loading ? (
              <SkeletonLoader />
            ) : (
              <BalanceTableContent data={borrowsData} />
            )}
          </TabsContent>
          <TabsContent value="open-orders">
            {loading ? (
              <SkeletonLoader />
            ) : (
              <BalanceTableContent data={openOrdersData} />
            )}
          </TabsContent>
          <TabsContent value="fill-history">
            {loading ? (
              <SkeletonLoader />
            ) : (
              <BalanceTableContent data={fillHistoryData} />
            )}
          </TabsContent>
          <TabsContent value="order-history">
            {loading ? (
              <SkeletonLoader />
            ) : (
              <BalanceTableContent data={orderHistoryData} />
            )}
          </TabsContent>
          <TabsContent value="position-history">
            {loading ? (
              <SkeletonLoader />
            ) : (
              <BalanceTableContent data={positionHistoryData} />
            )}
          </TabsContent>
        </Tabs>
      </div>
    </section>
  )
}

const SkeletonLoader = () => {
  return (
    <div className="animate-pulse px-2">
      {/* <div className="mb-2 h-6 w-1/3 rounded bg-gray-700"></div> */}
      {/* <div className="mb-2 h-6 w-full rounded bg-gray-700"></div> */}
      <div className="mb-2 h-6 w-full rounded bg-gray-700"></div>
      <div className="mb-2 h-6 w-full rounded bg-gray-700"></div>
    </div>
  )
}

const BalanceTableContent: React.FC<{ data: BalanceRow[] }> = ({ data }) => {
  return (
    <div className="overflow-x-auto px-2">
      <table className="w-full min-w-[700px] text-left">
        <thead>
          <tr className="text-sm ">
            <th className="py-2">Asset</th>
            <th className="py-2">Total Balance</th>
            <th className="py-2">Available Balance</th>
            <th className="py-2">Lend & Borrow</th>
            <th className="py-2">Open Orders</th>
            <th className="py-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row, index) => (
            <tr key={index} className="border-t text-sm ">
              <td className="py-2">{row.asset}</td>
              <td className="py-2">{row.totalBalance}</td>
              <td className="py-2">{row.availableBalance}</td>
              <td className="py-2">{row.lendBorrow}</td>
              <td className="py-2">{row.openOrders}</td>
              <td className="py-2">{row.actions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface BalanceRow {
  asset: string
  totalBalance: string
  availableBalance: string
  lendBorrow: string
  openOrders: string
  actions: string
}

const balancesData: BalanceRow[] = [
  {
    asset: "BTC",
    totalBalance: "1.5",
    availableBalance: "1.2",
    lendBorrow: "0.3",
    openOrders: "0.1",
    actions: "Trade",
  },
]

const positionsData: BalanceRow[] = [
  {
    asset: "ETH",
    totalBalance: "10",
    availableBalance: "8",
    lendBorrow: "2",
    openOrders: "1",
    actions: "Manage",
  },
]

const borrowsData: BalanceRow[] = [
  {
    asset: "USDT",
    totalBalance: "5000",
    availableBalance: "4000",
    lendBorrow: "1000",
    openOrders: "200",
    actions: "Repay",
  },
]

const openOrdersData: BalanceRow[] = [
  {
    asset: "SOL",
    totalBalance: "50",
    availableBalance: "30",
    lendBorrow: "20",
    openOrders: "5",
    actions: "Cancel",
  },
]

const fillHistoryData: BalanceRow[] = [
  {
    asset: "XRP",
    totalBalance: "1000",
    availableBalance: "900",
    lendBorrow: "100",
    openOrders: "50",
    actions: "View",
  },
]

const orderHistoryData: BalanceRow[] = [
  {
    asset: "ADA",
    totalBalance: "2000",
    availableBalance: "1800",
    lendBorrow: "200",
    openOrders: "100",
    actions: "Details",
  },
]

const positionHistoryData: BalanceRow[] = [
  {
    asset: "DOT",
    totalBalance: "500",
    availableBalance: "450",
    lendBorrow: "50",
    openOrders: "20",
    actions: "Check",
  },
]

export default BalanceArea
