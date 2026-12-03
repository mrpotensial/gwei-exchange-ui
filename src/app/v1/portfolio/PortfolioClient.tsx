"use client"

import { TransactionsProvider } from "@/providers/transactions-provider"
import WalletAddressBar from "./components/WalletAddressBar"
import NetWorthCard from "./components/NetWorthCard"
import PortfolioInsights from "./components/PortfolioInsights"
import PortfolioTabs from "./components/PortfolioTabs"

/**
 * Jupiter-style Portfolio Page
 *
 * Layout:
 * - Wallet Address Bar (avatar, address, copy/bookmark, send/receive/import/export, refresh/settings)
 * - Two columns: Net Worth Card + Portfolio Insights (Yield/Chart/Breakdown carousel)
 * - Full tabs section: Balances, Positions, Borrows, Orders, History
 */
export default function PortfolioClient() {
  return (
    <main className="container mx-auto px-4 py-6 max-w-6xl">
      <TransactionsProvider>
        <div className="space-y-6">
          {/* Wallet Address Bar */}
          <WalletAddressBar />

          {/* Two Column Layout: Net Worth + Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <NetWorthCard />
            <PortfolioInsights />
          </div>

          {/* Full Portfolio Tabs */}
          <PortfolioTabs />
        </div>
      </TransactionsProvider>
    </main>
  )
}
