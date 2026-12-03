import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const SpotTable: React.FC = () => {
  return (
    <section>
      <div className="rounded-lg bg-card2 p-4">
        <Tabs defaultValue="spot">
          <div className="mb-4 ">
            <TabsList className="bg-card2 ">
              <TabsTrigger value="spot">Spot</TabsTrigger>
              <TabsTrigger value="market">Market</TabsTrigger>
              <TabsTrigger value="lending">Lending</TabsTrigger>
              <TabsTrigger value="favorites">Favorites</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="spot">
            <TableContent data={spotData} columns={spotColumns} />
          </TabsContent>
          <TabsContent value="market">
            <TableContent data={marketData} columns={marketColumns} />
          </TabsContent>
          <TabsContent value="lending">
            <LendingTableContent data={lendingData} />
          </TabsContent>
          <TabsContent value="favorites">
            <TableContent data={favoritesData} columns={spotColumns} />
          </TabsContent>
        </Tabs>
      </div>
    </section>
  )
}

const TableContent: React.FC<{ data: TableRow[]; columns: string[] }> = ({
  data,
  columns,
}) => {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs md:text-sm">
        <thead>
          <tr>
            {columns.map((col, index) => (
              <th key={index} className="whitespace-nowrap px-2 py-2 md:px-4">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, index) => (
            <tr key={index}>
              {Object.values(row).map((value, idx) => (
                <td key={idx} className="whitespace-nowrap px-2 py-2 md:px-4">
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const LendingTableContent: React.FC<{ data: LendingRow[] }> = ({ data }) => {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs md:text-sm">
        <thead>
          <tr>
            <th className="px-2 py-2 md:px-4">Name</th>
            <th className="px-2 py-2 md:px-4">Lend APY</th>
            <th className="px-2 py-2 md:px-4">Borrow APY</th>
            <th className="hidden px-2 py-2 md:table-cell md:px-4">
              Total Lent
            </th>
            <th className="hidden px-2 py-2 md:table-cell md:px-4">
              Total Borrowed
            </th>
            <th className="px-2 py-2 md:px-4">Utilization</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row, index) => (
            <tr key={index}>
              <td className="px-2 py-2 md:px-4">{row.name}</td>
              <td className="px-2 py-2 md:px-4">{row.lendApy}</td>
              <td className="px-2 py-2 md:px-4">{row.borrowApy}</td>
              <td className="hidden px-2 py-2 md:table-cell md:px-4">
                {row.totalLent}
              </td>
              <td className="hidden px-2 py-2 md:table-cell md:px-4">
                {row.totalBorrowed}
              </td>
              <td className="px-2 py-2 md:px-4">{row.utilization}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface TableRow {
  name: string
  price: string
  marketCap: string
  volume: string
  change: string
  last7Days: string
}

interface LendingRow {
  name: string
  lendApy: string
  borrowApy: string
  totalLent: string
  totalBorrowed: string
  utilization: string
}

const spotColumns = [
  "Name",
  "Price",
  "Market Cap",
  "24h Volume",
  "24h Change",
  "Last 7 Days",
]
const marketColumns = [...spotColumns]

const spotData: TableRow[] = [
  {
    name: "Bitcoin",
    price: "$95,583.00",
    marketCap: "$1.9T",
    volume: "$2.6M",
    change: "-3.76%",
    last7Days: "...",
  },
]

const marketData: TableRow[] = [
  {
    name: "Ethereum",
    price: "$5,000.00",
    marketCap: "$600B",
    volume: "$1.2M",
    change: "+2.15%",
    last7Days: "...",
  },
]

const lendingData: LendingRow[] = [
  {
    name: "Aave",
    lendApy: "3.5%",
    borrowApy: "5.2%",
    totalLent: "$500M",
    totalBorrowed: "$250M",
    utilization: "50%",
  },
]

const favoritesData: TableRow[] = [
  {
    name: "Solana",
    price: "$150.00",
    marketCap: "$80B",
    volume: "$900K",
    change: "-0.50%",
    last7Days: "...",
  },
]

export default SpotTable
