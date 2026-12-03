/**
 * Links in the status bar. To change one, set its variable (NEXT_PUBLIC_LINK_X, NEXT_PUBLIC_LINK_TELEGRAM,
 * NEXT_PUBLIC_LINK_DISCORD, NEXT_PUBLIC_LINK_DOCS) or change the default here. See docs/frontend/21-global.md, "Change the status bar links".
 * X (@GweiExchange) and Discord (the invite of the v1 Markets banner) have Gwei defaults. Telegram and Docs have no known Gwei
 * address yet: their icons show, but they are not links until a URL is set. No link points at a generic site.
 */
export const SOCIAL_LINKS = {
  x: process.env.NEXT_PUBLIC_LINK_X || "https://x.com/GweiExchange",
  telegram: process.env.NEXT_PUBLIC_LINK_TELEGRAM || "",
  discord: process.env.NEXT_PUBLIC_LINK_DISCORD || "https://discord.gg/gwei-exchange",
  docs: process.env.NEXT_PUBLIC_LINK_DOCS || "",
} as const

/**
 * The legal pages under the login form. Set them with NEXT_PUBLIC_LINK_TERMS and NEXT_PUBLIC_LINK_PRIVACY.
 * No default, as above: the pages do not exist yet, and the login line shows only the links that are set.
 */
export const LEGAL_LINKS = {
  terms: process.env.NEXT_PUBLIC_LINK_TERMS || "",
  privacy: process.env.NEXT_PUBLIC_LINK_PRIVACY || "",
} as const
