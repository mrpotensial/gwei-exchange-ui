import { vercel } from "@t3-oss/env-core/presets"
import { createEnv } from "@t3-oss/env-nextjs"
import { z } from "zod"

export const env = createEnv({
  /**
   * CLIENT-SIDE ENVIRONMENT VARIABLES
   * These are exposed to the browser and included in the bundle
   * ONLY use NEXT_PUBLIC_ prefix for truly public, non-sensitive data
   */
  client: {
    // Network configuration (safe to expose)
    // "monad-mainnet" and "mainnet" select Monad mainnet (chain 143). "monad-testnet" and "testnet" select Monad testnet.
    // "monad" (v1 name for testnet) and "sepolia" keep working. All real data lives on mainnet, so it is the default.
    NEXT_PUBLIC_NETWORK: z
      .enum(["monad-mainnet", "mainnet", "monad-testnet", "testnet", "monad", "sepolia"])
      .default("monad-mainnet"),

    // Fusion front end (src/fusion/lib/env.ts reads these two with its own parser, so the values stay plain strings).
    // "false" hides the Faucet tab, /faucet and every "Get test tokens" button. Default: shown.
    NEXT_PUBLIC_FAUCET_ENABLED: z.string().optional(),
    // Mode overrides for the data services, for example "limit=live,alerts=mock". Empty means the defaults.
    NEXT_PUBLIC_FUSION_DATA: z.string().optional(),
    // Web push public key (public by design). The matching private key is the server variable VAPID_PRIVATE_KEY.
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().optional(),

    // Public URLs (safe to expose)
    NEXT_PUBLIC_APP_URL: z.string().url().optional(),
    NEXT_PUBLIC_BASE_URL: z.string().url().default("https://api.turnkey.com"),
    NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),

    // OAuth Client IDs (safe to expose - public by design)
    NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID: z.string().min(1),
    NEXT_PUBLIC_APPLE_OAUTH_CLIENT_ID: z.string().optional(),
    NEXT_PUBLIC_FACEBOOK_CLIENT_ID: z.string().optional(),
    NEXT_PUBLIC_FACEBOOK_GRAPH_API_VERSION: z.string().optional(),
    NEXT_PUBLIC_FACEBOOK_AUTH_VERSION: z.string().optional(),
    NEXT_PUBLIC_DISCORD_CLIENT_ID: z.string().optional(),

    // Turnkey public identifiers (relatively safe, but shouldn't be org ID)
    NEXT_PUBLIC_RP_ID: z.string().optional(),
    NEXT_PUBLIC_ORGANIZATION_ID: z.string().min(1),
    NEXT_PUBLIC_AUTH_PROXY_ID: z.string().min(1),
    NEXT_PUBLIC_AUTH_PROXY_URL: z.string().optional(),

    // REMOVED: API keys should NEVER be NEXT_PUBLIC_!
    // NEXT_PUBLIC_ALCHEMY_API_KEY - MOVED TO SERVER
    // NEXT_PUBLIC_PIMLICO_API_KEY - MOVED TO SERVER
    // NEXT_PUBLIC_BLOCKVISION_API_KEY - MOVED TO SERVER
  },

  /**
   * SERVER-SIDE ENVIRONMENT VARIABLES
   * These are NEVER exposed to the browser
   * Use these for API keys, secrets, private keys, etc.
   */
  server: {
    // Node environment
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

    // Blockchain API Keys (SERVER-ONLY - SECURITY FIX)
    ALCHEMY_API_KEY: z.string().min(1), // Made required - supports both Sepolia and Monad
    PIMLICO_API_KEY: z.string().optional(),
    BLOCKVISION_API_KEY: z.string().optional(),
    COINGECKO_API_KEY: z.string().optional(),

    // Facebook OAuth secret
    FACEBOOK_SECRET_SALT: z.string().optional(),

    // Web Push secrets
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    SECRET_KEY: z.string().optional(),

    // Database (if used)
    DATABASE_URL: z.string().url().optional(),
  },

  /**
   * Runtime environment mapping
   * Maps environment variables to the schema above
   */
  runtimeEnv: {
    // Client variables
    NEXT_PUBLIC_NETWORK: process.env.NEXT_PUBLIC_NETWORK,
    NEXT_PUBLIC_FAUCET_ENABLED: process.env.NEXT_PUBLIC_FAUCET_ENABLED,
    NEXT_PUBLIC_FUSION_DATA: process.env.NEXT_PUBLIC_FUSION_DATA,
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_BASE_URL: process.env.NEXT_PUBLIC_BASE_URL,
    NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: process.env.NEXT_PUBLIC_VERCEL_URL,
    NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID: process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID,
    NEXT_PUBLIC_APPLE_OAUTH_CLIENT_ID: process.env.NEXT_PUBLIC_APPLE_OAUTH_CLIENT_ID,
    NEXT_PUBLIC_FACEBOOK_CLIENT_ID: process.env.NEXT_PUBLIC_FACEBOOK_CLIENT_ID,
    NEXT_PUBLIC_FACEBOOK_GRAPH_API_VERSION: process.env.NEXT_PUBLIC_FACEBOOK_GRAPH_API_VERSION,
    NEXT_PUBLIC_FACEBOOK_AUTH_VERSION: process.env.NEXT_PUBLIC_FACEBOOK_AUTH_VERSION,
    NEXT_PUBLIC_DISCORD_CLIENT_ID: process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID,
    NEXT_PUBLIC_RP_ID: process.env.NEXT_PUBLIC_RP_ID,
    NEXT_PUBLIC_ORGANIZATION_ID: process.env.NEXT_PUBLIC_ORGANIZATION_ID,
    NEXT_PUBLIC_AUTH_PROXY_ID: process.env.NEXT_PUBLIC_AUTH_PROXY_ID,
    NEXT_PUBLIC_AUTH_PROXY_URL: process.env.NEXT_PUBLIC_AUTH_PROXY_URL,

    // Server variables
    NODE_ENV: process.env.NODE_ENV,
    ALCHEMY_API_KEY: process.env.ALCHEMY_API_KEY, // NO NEXT_PUBLIC_!
    PIMLICO_API_KEY: process.env.PIMLICO_API_KEY, // NO NEXT_PUBLIC_!
    BLOCKVISION_API_KEY: process.env.BLOCKVISION_API_KEY, // NO NEXT_PUBLIC_!
    COINGECKO_API_KEY: process.env.COINGECKO_API_KEY,
    FACEBOOK_SECRET_SALT: process.env.FACEBOOK_SECRET_SALT,
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    SECRET_KEY: process.env.SECRET_KEY,
    DATABASE_URL: process.env.DATABASE_URL,
  },

  // Skip validation during build if needed
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,

  // Treat empty strings as undefined
  emptyStringAsUndefined: true,

  extends: [vercel()],
})
