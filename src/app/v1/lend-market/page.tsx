import React from "react"

import CarouselBanner from "@/components/CarouselBanner"

import LendingTableContent from "./LendingTableContent"

const Market = () => {
  return (
    <div className=" mx-auto md:m-4">
      <section className="relative mb-2 md:mb-4 rounded-lg">
        <CarouselBanner />
      </section>

      {/* Lending Market Table - Data fetched from API */}
      <div className="overflow-x-auto">
        <LendingTableContent />
      </div>
    </div>
  )
}

export default Market
