"use client"

/**
 * Version 1 layout. Routes under `src/app/v1` are the old app, kept for side-by-side checks until it is deleted.
 * The root layout holds what both versions need. This component adds the v1 only chrome: theme, MobX stores,
 * notifications, the v1 toaster, loaders and the install popup, and for the dashboard pages the navbar, footer and scroll area.
 */
import { usePathname } from "next/navigation"

import { AuthProvider } from "@/providers/auth-provider"
import { ThemeProvider } from "@/providers/theme-provider"
import { WalletsProvider } from "@/providers/wallet-provider"
import { StoreProvider } from "@/stores/storeProvider"
import AppLoader from "@/components/AppLoader"
import MobileBottomMenuV2 from "@/components/MobileBottomMenuV2"
import NavMenu from "@/components/NavMenu"
import { NotificationProvider } from "@/components/notification/useNotification"
import PWAInstallPopup from "@/components/pwa/PWAInstallPopup"
import PWAManager from "@/components/pwa/PWAManager"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Toaster } from "@/components/ui/sonner"

import Footer from "./Footer"
import LoadingBar from "./loading-bar"

function DashboardChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  // Add margin-top for mobile - navbar is hidden only on detail pages
  const isSpotDetailPage = pathname.match(/^(\/v1)?\/spot\/[^\/]+$/)
  const isLendDetailPage = pathname.match(/^(\/v1)?\/lend-market\/[^\/]+$/)
  const shouldHideNavbarOnMobile = isSpotDetailPage || isLendDetailPage

  // If navbar is visible on mobile, add top padding; otherwise use minimal padding
  const mobileTopPadding = shouldHideNavbarOnMobile ? "pt-2 md:pt-10" : "pt-16 md:pt-10"

  return (
    <main className="h-screen overflow-hidden bg-background">
      <WalletsProvider>
        <NavMenu />
        <MobileBottomMenuV2 />

        <ScrollArea className="h-full [&>div>div[style]]:!block">
          <div className={`w-full px-2 pb-20 ${mobileTopPadding} md:pb-6`}>
            {children}
            <Footer />
          </div>
        </ScrollArea>
      </WalletsProvider>
    </main>
  )
}

export default function V1Chrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  // The (landing) group (email link page) has its own layout and never had the dashboard chrome.
  const isLanding = pathname.startsWith("/v1/email-auth")

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <LoadingBar />
      <AppLoader />
      <AuthProvider>
        <StoreProvider>
          <NotificationProvider>
            {isLanding ? children : <DashboardChrome>{children}</DashboardChrome>}
            <Toaster />
            <PWAManager />
            <PWAInstallPopup />
          </NotificationProvider>
        </StoreProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
