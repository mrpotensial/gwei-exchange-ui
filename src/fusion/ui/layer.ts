import { fusionFontClass } from "../styles/fonts"
import { cn } from "../lib/cn"

/**
 * Class names for content that Radix portals out of `.fusion-root` (dialogs, popovers, menus,
 * tooltips, sheets). The tokens and the font variables are scoped to `.fusion-root`, so portaled
 * content must carry them itself.
 */
export const layerClass = cn("fusion-layer", fusionFontClass)
