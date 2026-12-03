import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

const FONT_SIZES = [11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 28, 36, 44, 52].map((n) => `fu-${n}`)

/**
 * tailwind-merge that knows the Fusion theme keys. Without this, `text-fu-13` (a font size) and
 * `text-fu-text` (a colour) look the same to the merger and one would drop the other.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: FONT_SIZES }],
      shadow: [{ shadow: ["fu-toast", "fu-menu", "fu-pop", "fu-dialog", "fu-sheet-up", "fu-ring-gap", "fu-ring-well"] }],
    },
    theme: {
      borderRadius: ["fu-panel", "fu-block", "fu-row", "fu-sm", "fu-xs", "fu-input", "fu-pill", "fu-round", "fu-sheet", "fu-tabbar"],
    },
  },
})

/** Join class names and resolve Tailwind conflicts. The last class wins. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
