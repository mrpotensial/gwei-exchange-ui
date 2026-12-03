import { notFound } from "next/navigation"
import "@/fusion/styles/fusion.css"
import { fusionFontClass } from "@/fusion/styles/fonts"

export const metadata = { title: "Fusion kit", robots: { index: false, follow: false } }

/**
 * Development gallery of the Fusion ui kit. A production build returns 404.
 * The (fusion) layout does not exist yet, so this page sets up the root class itself.
 */
export default async function KitPage() {
  if (process.env.NODE_ENV === "production") notFound()
  const { KitGallery } = await import("@/fusion/ui/kit-gallery")
  return (
    <div className={`fusion-root ${fusionFontClass} min-h-screen`}>
      <KitGallery />
    </div>
  )
}
