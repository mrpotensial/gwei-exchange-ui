import { SiteConfig } from "@/types"

const baseUrl =
  process.env.NEXT_PUBLIC_VERCEL_ENV === "production"
    ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}`
    : `https://${process.env.NEXT_PUBLIC_VERCEL_BRANCH_URL}`

export const siteConfig: SiteConfig = {
  name: "Gwei Exchange",
  author: "GE Team",
  description:
    "Spot trading and lending on Monad. Trade tokens at live prices and supply or borrow assets in lending markets.",
  keywords: [
    "Gwei Exchange",
    "Monad",
    "DEX",
    "spot trading",
    "token swap",
    "crypto lending",
    "DeFi",
  ],
  url: {
    base: baseUrl,
    author: baseUrl,
  },
  links: {
    github: "https://github.com/tkhq/demo-embedded-wallet",
  },
  ogImage: `${baseUrl}/og.jpg`,
}
