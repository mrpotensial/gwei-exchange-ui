// NOTE: PWA disabled - using custom minimal sw.js registered manually
// This prevents workbox from precaching 1000+ files causing retry loops

const fs = require('fs')
const path = require('path')

/**
 * One redirect for each lending reserve: /lend-market/<underlying address> to /lend/<symbol>.
 * The reserves are read from src/config/lending.ts (the single source) because a CommonJS config cannot import TypeScript.
 * A reserve address that is not in the file falls through to the generic /lend-market/:address rule below,
 * and the Lend detail page accepts an address and canonicalises it to the symbol.
 */
function lendReserveRedirects() {
    try {
        const text = fs.readFileSync(path.join(__dirname, 'src', 'config', 'lending.ts'), 'utf8')
        const start = text.indexOf('export const LENDING_RESERVES')
        if (start < 0) return []
        const end = text.indexOf('\n]', start)
        const block = text.slice(start, end < 0 ? undefined : end)
        const re = /symbol:\s*"([^"]+)"[\s\S]*?\n\s*address:\s*"(0x[a-fA-F0-9]{40})"/g
        const out = []
        const seen = new Set()
        let m
        while ((m = re.exec(block)) !== null) {
            const [, symbol, address] = m
            for (const source of new Set([address, address.toLowerCase()])) {
                if (seen.has(source)) continue
                seen.add(source)
                out.push({ source: `/lend-market/${source}`, destination: `/lend/${symbol}`, permanent: true })
            }
        }
        return out
    } catch (error) {
        console.warn('[next.config] Could not read lending reserves for redirects:', error && error.message)
        return []
    }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
    // SECURITY FIX: Remove all env variables from here
    // Variables are automatically available via process.env in server-side code
    // Only NEXT_PUBLIC_* variables are exposed to the client (via env.mjs)

    // Remove publicRuntimeConfig - not needed with env.mjs validation
    // publicRuntimeConfig: {},

    // Remove env object entirely - SECURITY RISK!
    // Server-only variables (no NEXT_PUBLIC_ prefix) are accessed via process.env
    // Client-safe variables (NEXT_PUBLIC_ prefix) are handled by env.mjs
    // env: {},

    // Other Next.js configuration
    reactStrictMode: true,

    // Turbopack config (default bundler in Next.js 16 for dev)
    // Production build uses --webpack flag (see package.json scripts)
    turbopack: {
        // A stray pnpm-lock.yaml in the home folder made Next infer the home folder as the workspace root.
        root: __dirname,
        resolveAlias: {
            // Node.js built-in modules: provide empty modules for browser/client builds
            // Required for Turnkey SDK packages that import these at top level
            fs: { browser: './src/lib/empty-module.ts' },
            net: { browser: './src/lib/empty-module.ts' },
            tls: { browser: './src/lib/empty-module.ts' },
        },
    },

    experimental: {
        // The on-disk Turbopack cache grew to 1.8 GB and restoring it ran memory past 3.5 GB within seconds
        // while /markets never finished compiling. Writing it adds about 1 GB on top of the compile peak.
        // A cold compile of /markets takes about 7s and peaks around 2.5 GB.
        turbopackFileSystemCacheForDev: false,
    },

    // Image optimization - allow external token logo domains
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 's2.coinmarketcap.com',
            },
            {
                protocol: 'https',
                hostname: 'assets.coingecko.com',
            },
            {
                protocol: 'https',
                hostname: 'raw.githubusercontent.com',
            },
            {
                protocol: 'https',
                hostname: 'placehold.co',
            },
        ],
    },

    // Webpack config for Turnkey v5.x ESM modules
    webpack: (config, { isServer }) => {
        if (!isServer) {
            // Transpile Turnkey packages to handle ESM exports
            config.resolve.fallback = {
                ...config.resolve.fallback,
                fs: false,
                net: false,
                tls: false,
                // @turnkey/core conditionally imports React Native modules (mobile storage, passkey stamper)
                // These are unused in web — stub them out to prevent build warnings
                '@turnkey/react-native-passkey-stamper': false,
                '@react-native-async-storage/async-storage': false,
                'react-native-keychain': false,
            }
        }

        // Add rule to handle @turnkey packages
        config.module.rules.push({
            test: /\.mjs$/,
            include: /node_modules/,
            type: 'javascript/auto',
        })

        return config
    },

    // Transpile Turnkey packages for ESM compatibility
    transpilePackages: [
        '@turnkey/sdk-browser',
        '@turnkey/sdk-react',
        '@turnkey/react-wallet-kit',
        '@turnkey/crypto',
        '@turnkey/encoding',
        '@turnkey/http',
        '@turnkey/viem',
        '@turnkey/wallet-stamper',
        '@peculiar/asn1-schema',
    ],

    // Fusion (v2) routes. The old v1 pages live under /v1 for side-by-side checks.
    // A redirect keeps the query string of the request unless the destination sets its own.
    async redirects() {
        return [
            // The root opens Markets. Not permanent: the OAuth return and the landing may change later.
            { source: '/', destination: '/markets', permanent: false },
            { source: '/market', destination: '/markets', permanent: true },
            { source: '/home', destination: '/markets', permanent: true },
            // /spot?address=A&pair=P opens /trade/A. /spot with no address opens /trade (the last pair).
            {
                source: '/spot',
                has: [{ type: 'query', key: 'address', value: '(?<address>0x[a-fA-F0-9]{40})' }],
                destination: '/trade/:address',
                permanent: true,
            },
            { source: '/spot', destination: '/trade', permanent: true },
            // /swap?from=A&to=B opens Lite on B with A as the pay token. There is no Swap destination any more.
            {
                source: '/swap',
                has: [
                    { type: 'query', key: 'from', value: '(?<from>0x[a-fA-F0-9]{40})' },
                    { type: 'query', key: 'to', value: '(?<to>0x[a-fA-F0-9]{40})' },
                ],
                destination: '/trade/:to?view=lite&from=:from',
                permanent: true,
            },
            {
                source: '/swap',
                has: [{ type: 'query', key: 'to', value: '(?<to>0x[a-fA-F0-9]{40})' }],
                destination: '/trade/:to?view=lite',
                permanent: true,
            },
            { source: '/swap', destination: '/trade?view=lite', permanent: true },
            { source: '/lend-market', destination: '/lend', permanent: true },
            ...lendReserveRedirects(),
            { source: '/lend-market/:address', destination: '/lend/:address', permanent: true },
        ]
    },

    // SECURITY: Add comprehensive security headers
    async headers() {
        return [
            {
                // Apply security headers to all routes
                source: '/:path*',
                headers: [
                    {
                        key: 'X-DNS-Prefetch-Control',
                        value: 'on'
                    },
                    {
                        key: 'Strict-Transport-Security',
                        value: 'max-age=63072000; includeSubDomains; preload'
                    },
                    {
                        key: 'X-Frame-Options',
                        value: 'SAMEORIGIN'
                    },
                    {
                        key: 'X-Content-Type-Options',
                        value: 'nosniff'
                    },
                    {
                        key: 'X-XSS-Protection',
                        value: '1; mode=block'
                    },
                    {
                        key: 'Referrer-Policy',
                        value: 'strict-origin-when-cross-origin'
                    },
                    {
                        key: 'Permissions-Policy',
                        value: 'camera=(), microphone=(), geolocation=()'
                    },
                    {
                        key: 'Content-Security-Policy',
                        value: [
                            "default-src 'self'",
                            "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://accounts.google.com https://appleid.cdn-apple.com https://connect.facebook.net",
                            "style-src 'self' 'unsafe-inline' blob: https://fonts.googleapis.com",
                            "font-src 'self' https://fonts.gstatic.com data:",
                            "img-src 'self' data: blob: https: http:",
                            "connect-src 'self' https://api.gwei.exchange wss://api.gwei.exchange https://rpc.monad.xyz https://*.alchemy.com https://api.turnkey.com https://authproxy.turnkey.com https://*.turnkey.com https://accounts.google.com https://appleid.apple.com https://graph.facebook.com https://discord.com https://*.coinmarketcap.com",
                            "frame-src 'self' blob: https://accounts.google.com https://appleid.apple.com https://www.facebook.com https://discord.com https://export.turnkey.com https://import.turnkey.com",
                            "worker-src 'self' blob:",
                            "object-src 'none'",
                            "base-uri 'self'",
                            "form-action 'self'",
                            "frame-ancestors 'self'",
                        ].join('; ')
                    },
                ],
            },
            {
                // TradingView charting library - long cache (immutable bundles)
                source: '/static/charting_library/:path*',
                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'public, max-age=31536000, immutable'
                    },
                ],
            },
            {
                // API routes with CORS
                source: '/api/:path*',
                headers: [
                    {
                        key: 'Access-Control-Allow-Credentials',
                        value: 'true'
                    },
                    {
                        key: 'Access-Control-Allow-Origin',
                        value: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
                    },
                    {
                        key: 'Access-Control-Allow-Methods',
                        value: 'GET, POST, PUT, DELETE, OPTIONS'
                    },
                    {
                        key: 'Access-Control-Allow-Headers',
                        value: 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization'
                    },
                ],
            },
        ]
    },
}

module.exports = nextConfig
