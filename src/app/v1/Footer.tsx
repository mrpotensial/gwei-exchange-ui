"use client"

import { useState } from "react"
import { observer } from "mobx-react-lite"
import { FaBook } from "react-icons/fa"
import { FaDiscord, FaTelegram, FaXTwitter } from "react-icons/fa6"
import { FiSettings } from "react-icons/fi"
import TokenMarquee from "@/components/TokenMarquee"
import TradingSettingsModal from "@/components/modals/TradingSettingsModal"
import { Badge } from "@/components/ui/badge"
import settingsStore from "@/stores/settingsStore"

const Footer = observer(() => {
  const [showSettings, setShowSettings] = useState(false)

  const currentPreset = settingsStore.getCurrentPreset()

  return (
    <>
      <footer className="fixed bottom-0 left-0 right-0 z-50 hidden border-0 border-border bg-background p-1 md:block">
        <div className="mx-auto flex items-center justify-between text-sm text-muted-foreground">
          {/* Left */}
          <div className="flex items-center gap-3">
            <span className="font-medium text-green-500">● Connected</span>

            {/* Active Preset Display */}
            {currentPreset && (
              <button
                onClick={() => setShowSettings(true)}
                className="flex items-center gap-1 hover:opacity-80 transition-opacity"
              >
                <Badge variant="outline" className="text-xs text-blue-500 border-blue-500 hover:bg-blue-500/10">
                  {currentPreset.name}
                </Badge>
              </button>
            )}

            <button
              onClick={() => setShowSettings(true)}
              className="text-xs text-muted-foreground hover:text-white transition-colors"
              title="Trading Settings"
            >
              <FiSettings className="h-3 w-3" />
            </button>
          </div>

          {/* Token Marquee - Center */}
          <div className="flex-1 mx-8 overflow-hidden">
            <TokenMarquee />
          </div>

          {/* Right */}
          <div className="flex items-center gap-4">
            <a href="https://x.com" target="_blank" rel="noopener noreferrer">
              <FaXTwitter className="h-4 w-4 transition-colors hover:text-primary" />
            </a>
            <a href="https://t.me" target="_blank" rel="noopener noreferrer">
              <FaTelegram className="h-4 w-4 transition-colors hover:text-primary" />
            </a>
            <a
              href="https://discord.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              <FaDiscord className="h-4 w-4 transition-colors hover:text-primary" />
            </a>
            <a href="/docs" target="_blank" rel="noopener noreferrer">
              <FaBook className="h-4 w-4 transition-colors hover:text-primary" />
            </a>
          </div>
        </div>
      </footer>

      <TradingSettingsModal
        open={showSettings}
        onOpenChange={setShowSettings}
      />
    </>
  )
})

export default Footer
