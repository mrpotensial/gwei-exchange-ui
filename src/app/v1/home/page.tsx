import BalancesPositions from "@/components/BalancesPositions"
import CryptoSection from "./CryptoSection"
import Header from "./Header"
import MainSection from "./MainSection"
import SpotTable from "./SpotTable"

const Swap: React.FC = () => {
  return (
    <div className="text-white">
      <div className="flex flex-col gap-2 md:container md:gap-4">
        <MainSection />
        <CryptoSection />
        <BalancesPositions />
      </div>
    </div>
  )
}

export default Swap
