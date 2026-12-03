import { Figtree, JetBrains_Mono } from "next/font/google"

/**
 * Figtree for all UI text and numbers. Weight 800 is used by hero numbers and the large
 * primary buttons, so it loads with the other weights.
 */
const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-figtree",
  display: "swap",
})

/** JetBrains Mono for the order book, recent trades and addresses only. */
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains",
  display: "swap",
})

/**
 * Class name that defines --font-figtree and --font-jetbrains. Put it on the element that
 * has the `fusion-root` class. Portaled overlays use `layerClass` from the ui kit, which adds it.
 */
export const fusionFontClass = `${figtree.variable} ${jetbrainsMono.variable}`
