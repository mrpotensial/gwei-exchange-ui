import CarouselBanner from "@/components/CarouselBanner"
import MarketTableWrapper from "./market/MarketDataWrapper"

export default function RootPage() {
  return (
    <div className="mx-auto md:m-4">
      <section className="relative mb-2 md:mb-4 rounded-lg">
        <CarouselBanner />
      </section>

      <MarketTableWrapper />
    </div>
  )
}
