type CryptoItem = {
  name: string
  price: string
  change: string
  trend: "positive" | "negative"
}

const CryptoSection: React.FC = () => {
  const newItems: CryptoItem[] = [
    { name: "MOVE", price: "$1.20", change: "+71.21%", trend: "positive" },
    { name: "ANIME", price: "$0.0298", change: "-11.04%", trend: "negative" },
    { name: "J", price: "$0.2253", change: "-20.11%", trend: "negative" },
    { name: "MELANIA", price: "$1.46", change: "-12.75%", trend: "negative" },
    { name: "TRUMP", price: "$18.00", change: "-13.70%", trend: "negative" },
  ]

  const topGainers: CryptoItem[] = [
    { name: "MOVE", price: "$1.20", change: "+71.21%", trend: "positive" },
    { name: "LINK", price: "$23.59", change: "+6.91%", trend: "positive" },
    { name: "ZEX", price: "$0.04786", change: "+5.81%", trend: "positive" },
    { name: "SHFL", price: "$0.2157", change: "+2.71%", trend: "positive" },
    { name: "KMNO", price: "$0.09289", change: "+1.30%", trend: "positive" },
  ]

  const popularItems: CryptoItem[] = [
    { name: "SOL", price: "$200.65", change: "-5.00%", trend: "negative" },
    { name: "ETH", price: "$2,603.62", change: "-16.14%", trend: "negative" },
    { name: "BTC", price: "$95,583.00", change: "-3.76%", trend: "negative" },
    { name: "TRUMP", price: "$18.00", change: "-13.70%", trend: "negative" },
    { name: "SONIC", price: "$0.30893", change: "-20.42%", trend: "negative" },
  ]

  const renderCryptoItems = (items: CryptoItem[]) => {
    return items.map((item) => (
      <li key={item.name} className="flex justify-between py-2">
        <span className="flex items-center">
          <img
            alt="icon"
            className="mr-2 h-4 w-4"
            src="https://placehold.co/16x16"
          />
          {item.name}
        </span>
        <span
          className={
            item.trend === "positive" ? "text-green-500" : "text-red-500"
          }
        >
          {item.price} {item.change}
        </span>
      </li>
    ))
  }

  return (
    <section>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-4">
        {/* New Section */}
        <div className="rounded-lg bg-card2 p-4">
          <h2 className="mb-4 text-lg font-bold">New</h2>
          <ul>{renderCryptoItems(newItems)}</ul>
        </div>

        {/* Top Gainers Section */}
        <div className="rounded-lg bg-card2 p-4">
          <h2 className="mb-4 text-lg font-bold">Top Gainers</h2>
          <ul>{renderCryptoItems(topGainers)}</ul>
        </div>

        {/* Popular Section */}
        <div className="rounded-lg bg-card2 p-4">
          <h2 className="mb-4 text-lg font-bold">Popular</h2>
          <ul>{renderCryptoItems(popularItems)}</ul>
        </div>
      </div>
    </section>
  )
}

export default CryptoSection
