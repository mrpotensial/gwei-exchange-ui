import Image from "next/image"

const Header: React.FC = () => {
  return (
    <header className="flex items-center justify-between bg-card2 p-4">
      <div className="flex items-center space-x-4">
        <Image
          alt="Backpack logo"
          className="h-8 w-8"
          height={32}
          src="/backpack-logo.svg"
          width={32}
        />
        <span className="text-xl font-bold"></span>
        <nav className="hidden space-x-4 md:flex">
          <a className="hover:text-gray-400" href="#">
            Spot
          </a>
          <a className="hover:text-gray-400" href="#">
            Futures
          </a>
          <a className="hover:text-gray-400" href="#">
            Lend
          </a>
          <a className="hover:text-gray-400" href="#">
            More
          </a>
        </nav>
      </div>
      <div className="flex flex-grow items-center justify-center space-x-4">
        <input
          className="w-full max-w-md rounded-md bg-gray-700 px-4 py-2 focus:outline-none"
          placeholder="Search markets"
          type="text"
        />
      </div>
      <div className="flex items-center space-x-4">
        <button className="rounded-md bg-green-600 px-4 py-2 hover:bg-green-700">
          Deposit
        </button>
        <button className="rounded-md bg-blue-600 px-4 py-2 hover:bg-blue-700">
          Withdraw
        </button>
        <button className="rounded-md bg-purple-600 px-4 py-2 hover:bg-purple-700">
          Rewards
        </button>
        <i className="fas fa-cog text-gray-400 hover:text-gray-300"></i>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-700">
          <span className="text-sm font-bold">M</span>
        </div>
      </div>
    </header>
  )
}

export default Header
