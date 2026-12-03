"use client"

import { useState, useEffect } from "react"
import { observer } from "mobx-react-lite"
import {
  Wallet,
  Layers,
  Activity as ActivityIcon,
  Expand,
  ShoppingCart,
  History,
  FileText,
  TrendingUp,
  Grid3X3,
  List
} from "lucide-react"
import { useWallets } from "@/providers/wallet-provider"
import { balancesPositionsStore } from "@/stores/balancesPositionsStore"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"

// Import existing tab components from BalancesPositions
import {
  BalancesTab,
  PositionsTab,
  LendingTab,
  OrderHistoryTab,
  OpenOrdersTab,
  FillHistoryTab,
  PositionHistoryTab
} from "@/components/BalancesPositions/index"

type TabType = "balances" | "positions" | "lending" | "orders" | "history" | "orderHistory" | "positionHistory"
type ViewMode = "table" | "card"

const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
  { id: "balances", label: "Balances", icon: <Wallet className="h-4 w-4" /> },
  { id: "positions", label: "Positions", icon: <Layers className="h-4 w-4" /> },
  { id: "lending", label: "Lending", icon: <TrendingUp className="h-4 w-4" /> },
  { id: "orders", label: "Open Orders", icon: <ShoppingCart className="h-4 w-4" /> },
  { id: "history", label: "Fill History", icon: <History className="h-4 w-4" /> },
  { id: "orderHistory", label: "Order History", icon: <FileText className="h-4 w-4" /> },
  { id: "positionHistory", label: "Position History", icon: <ActivityIcon className="h-4 w-4" /> },
]

const PortfolioTabs = observer(() => {
  const [activeTab, setActiveTab] = useState<TabType>("balances")
  const [viewMode, setViewMode] = useState<ViewMode>("table")
  const [selectedRow, setSelectedRow] = useState<number | null>(null)
  const { state } = useWallets()
  const store = balancesPositionsStore

  // Load data when wallet changes
  useEffect(() => {
    const userAddress = state.selectedAccount?.address
    store.loadData(userAddress)
  }, [state.selectedAccount?.address])

  // Handler for updating selected row
  const handleSelectRow = (index: number | null) => {
    setSelectedRow(index)
    store.setSelectedRow(index)
  }

  return (
    <div className="rounded-xl border border-border/50 bg-card2">
      {/* Header with tabs */}
      <div className="flex items-center justify-between p-4 border-b border-border/50">
        <ScrollArea className="flex-1">
          <div className="flex items-center gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap",
                  activeTab === tab.id
                    ? "bg-white/10 text-white"
                    : "text-muted-foreground hover:text-white hover:bg-white/5"
                )}
              >
                {tab.icon}
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>

        <div className="flex items-center gap-2 ml-4">
          {/* View Mode Toggle */}
          <div className="flex items-center gap-1 bg-card3 rounded-lg p-1">
            <Button
              variant={viewMode === "table" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setViewMode("table")}
              className="p-0 h-7 w-7"
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              variant={viewMode === "card" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setViewMode("card")}
              className="p-0 h-7 w-7"
            >
              <Grid3X3 className="h-4 w-4" />
            </Button>
          </div>

          {/* Expand Button */}
          <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground hover:text-white">
            <span className="hidden sm:inline">Expand</span>
            <Expand className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="p-0">
        <ScrollArea className="h-[calc(100vh-500px)] min-h-[300px]">
          {activeTab === "balances" && (
            <BalancesTab
              viewMode={viewMode}
              selectedRow={selectedRow}
              onSelectRow={handleSelectRow}
            />
          )}
          {activeTab === "positions" && (
            <PositionsTab viewMode={viewMode} />
          )}
          {activeTab === "lending" && (
            <LendingTab viewMode={viewMode} />
          )}
          {activeTab === "orders" && (
            <OpenOrdersTab viewMode={viewMode} />
          )}
          {activeTab === "history" && (
            <FillHistoryTab viewMode={viewMode} />
          )}
          {activeTab === "orderHistory" && (
            <OrderHistoryTab viewMode={viewMode} />
          )}
          {activeTab === "positionHistory" && (
            <PositionHistoryTab viewMode={viewMode} />
          )}
        </ScrollArea>
      </div>
    </div>
  )
})

export default PortfolioTabs
