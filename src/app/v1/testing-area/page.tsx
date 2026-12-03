"use client"

import { useState } from "react"

import NotificationTest from "@/components/test/pwa-test/NotificationTest"

// import TrexRunner from "@/components/game/TrexRunner";

const Dashboard = () => {
  const [selectedComponent, setSelectedComponent] = useState("NotificationTest")

  // Historical state & Func
  const [symbol, setSymbol] = useState("Crypto.ETH/USD")
  const [days, setDays] = useState(7)

  const handleSymbolChange = (newSymbol: string) => {
    setSymbol(newSymbol)
  }

  const handleDaysChange = (newDays: number) => {
    setDays(newDays)
  }

  const renderComponent = () => {
    switch (selectedComponent) {
      case "NotificationTest":
        return <NotificationTest />
      case "NotificationTest":
        return <NotificationTest />
      default:
        return null
    }
  }

  return (
    <div className="w-full">
      <div className="flex flex-wrap gap-2 text-xs md:text-base">
        <button
          onClick={() => setSelectedComponent("NotificationTest")}
          className={`m-1 min-w-[150px] flex-1 rounded px-4 py-2 ${
            selectedComponent === "NotificationTest"
              ? "bg-primary-gold-500 text-white"
              : "bg-highlight-dark-500"
          }`}
        >
          Web Push
        </button>
      </div>
      <div className="bg-secondary-dark-500 max-h-[900px] overflow-scroll rounded-xl">
        {renderComponent()}
      </div>
    </div>
  )
}

export default Dashboard
