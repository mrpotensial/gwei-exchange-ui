import { Address } from "viem"

/**
 * Gwei Lending Protocol Configuration
 *
 * Deployed on Monad Mainnet - January 14, 2026
 * Based on Aave V3 architecture
 */

// Core Protocol Contracts
export const LENDING_CONTRACTS = {
  // Main Pool contract - handles all lending operations
  Pool: "0xb58a6c48fb9eD0A3c71353d7967C71F9EAf9359d" as Address,

  // Address provider for getting other contract addresses
  PoolAddressesProvider: "0xb1d473F111902c66Cc940376061139E73ec4b84D" as Address,

  // Pool configurator for admin operations
  PoolConfigurator: "0xa6c69e3296C17C85DD11935627e7b0C2F8fcD6A0" as Address,

  // Price Oracle for asset prices
  PriceOracle: "0xBf82FDf04ba2F23B3239b0C78a65659560B397f3" as Address,

  // Interest Rate Strategy
  InterestRateStrategy: "0x0568e92a1364F009C8B4E0ffD60D8bCF4162d744" as Address,
} as const

// Lending Reserve Configuration
export interface LendingReserve {
  symbol: string
  name: string
  address: Address
  decimals: number
  aTokenAddress: Address
  variableDebtTokenAddress: Address
  stableDebtTokenAddress?: Address
  ltv: number // basis points (7500 = 75%)
  liquidationThreshold: number // basis points (8000 = 80%)
  liquidationBonus: number // basis points (10500 = 5% bonus)
  reserveFactor: number // basis points (1000 = 10%)
  borrowingEnabled: boolean
  stableBorrowingEnabled: boolean
  usageAsCollateralEnabled: boolean
  // Price in USD (8 decimals from oracle)
  oraclePrice?: bigint
  logoUrl?: string
}

// Configured Reserves
export const LENDING_RESERVES: LendingReserve[] = [
  {
    symbol: "tWMON2",
    name: "Test Wrapped MON v2",
    address: "0xd4dC72cFdcAcdBc76921Df85DcC356eE499D67f6" as Address,
    decimals: 18,
    aTokenAddress: "0x3C8ea55d6b7A595BCE5e6B9678d3f2BBcdf4CA1E" as Address,
    variableDebtTokenAddress: "0x7154aE35c35c6D6ad05571115D9a1aB6Ba7ffB78" as Address,
    ltv: 7500, // 75%
    liquidationThreshold: 8000, // 80%
    liquidationBonus: 10500, // 5% bonus
    reserveFactor: 1000, // 10%
    borrowingEnabled: true,
    stableBorrowingEnabled: false,
    usageAsCollateralEnabled: true,
    oraclePrice: BigInt(50000000), // $0.50 in 8 decimals
    logoUrl: "https://s2.coinmarketcap.com/static/img/coins/64x64/30495.png",
  },
  {
    symbol: "tUSDC2",
    name: "Test USDC v2",
    address: "0x0e2876798e08664893e6d7DEB04fd343860c248e" as Address,
    decimals: 6,
    aTokenAddress: "0x5a6c8B417476463fc4Ec613dC91C1cf1DB07c051" as Address,
    variableDebtTokenAddress: "0x0F912f5Fd4C55e881B8Dd2C676f9354EAe51a100" as Address,
    stableDebtTokenAddress: "0x862eDf53f2ad4ae74E5FA6721389B06EDF80E680" as Address,
    ltv: 8000, // 80%
    liquidationThreshold: 8500, // 85%
    liquidationBonus: 10400, // 4% bonus
    reserveFactor: 1000, // 10%
    borrowingEnabled: true,
    stableBorrowingEnabled: true,
    usageAsCollateralEnabled: true,
    oraclePrice: BigInt(100000000), // $1.00 in 8 decimals
    logoUrl: "https://s2.coinmarketcap.com/static/img/coins/64x64/3408.png",
  },
  {
    symbol: "tUSDT",
    name: "Test USDT",
    address: "0x61Cb69c8C6D55bBB3590Ff780aE4DE4A6969a9ac" as Address,
    decimals: 6,
    aTokenAddress: "0x60b42ACc459b67645DdE24b4d5F73A85AaD51644" as Address,
    variableDebtTokenAddress: "0x9C1bD067fEf888F3439B303431eE3f1538Bc91D8" as Address,
    stableDebtTokenAddress: "0x8a92da40d645481785dB2cE2b1dC71Db2b0698E4" as Address,
    ltv: 8000,
    liquidationThreshold: 8500,
    liquidationBonus: 10400,
    reserveFactor: 1000,
    borrowingEnabled: true,
    stableBorrowingEnabled: true,
    usageAsCollateralEnabled: true,
    oraclePrice: BigInt(100000000), // $1.00 in 8 decimals
    logoUrl: "https://s2.coinmarketcap.com/static/img/coins/64x64/825.png",
  },
  {
    symbol: "tDAI",
    name: "Test DAI",
    address: "0x51Acba29fB705B98693fa2c3E4DcFA6c550B1148" as Address,
    decimals: 18,
    aTokenAddress: "0x4C839426d579C3AC277BFB55C1139B0E8697AB4E" as Address,
    variableDebtTokenAddress: "0x2Ce3b1D864D839c07Cf265f22803b6F6c17b0c4e" as Address,
    stableDebtTokenAddress: "0xc4bf6d0ef38310c0D89bf9d5F2632B003cBb6A0A" as Address,
    ltv: 8000,
    liquidationThreshold: 8500,
    liquidationBonus: 10400,
    reserveFactor: 1000,
    borrowingEnabled: true,
    stableBorrowingEnabled: true,
    usageAsCollateralEnabled: true,
    oraclePrice: BigInt(100000000), // $1.00 in 8 decimals
    logoUrl: "https://s2.coinmarketcap.com/static/img/coins/64x64/4943.png",
  },
  {
    symbol: "tWBTC",
    name: "Test WBTC",
    address: "0x63F178Da8101406b8ec50fA85F82b254fd71B529" as Address,
    decimals: 8,
    aTokenAddress: "0x713F776bb1E55512F47D1Cf045B895Bd444C0381" as Address,
    variableDebtTokenAddress: "0xDeaFb5C3b5611eE57885AC42b500B56AAE127eAd" as Address,
    stableDebtTokenAddress: "0xc6A2143da8A99b82CEbAF99be88B027eE89483f9" as Address,
    ltv: 7000,
    liquidationThreshold: 7500,
    liquidationBonus: 11000,
    reserveFactor: 1000,
    borrowingEnabled: true,
    stableBorrowingEnabled: false,
    usageAsCollateralEnabled: true,
    oraclePrice: BigInt(10000000000000), // $100,000 in 8 decimals
    logoUrl: "https://s2.coinmarketcap.com/static/img/coins/64x64/3717.png",
  },
  {
    symbol: "tWETH",
    name: "Test WETH",
    address: "0xa4bb20758E1F56CbD3B6aaaA8A689A00BaDfA9F2" as Address,
    decimals: 18,
    aTokenAddress: "0xAab07b63574B986E128F2d185C41F49fb8b4feb1" as Address,
    variableDebtTokenAddress: "0x92BdE376e22FFA268AfDceFcC3e45A0D35D3D116" as Address,
    stableDebtTokenAddress: "0x54593DcDCc6Adaf66C7635a1C7ff4E2bce24eef5" as Address,
    ltv: 7500,
    liquidationThreshold: 8000,
    liquidationBonus: 10500,
    reserveFactor: 1000,
    borrowingEnabled: true,
    stableBorrowingEnabled: false,
    usageAsCollateralEnabled: true,
    oraclePrice: BigInt(350000000000), // $3,500 in 8 decimals
    logoUrl: "https://s2.coinmarketcap.com/static/img/coins/64x64/1027.png",
  },
]

// Interest Rate Model Parameters (from DefaultReserveInterestRateStrategy)
export const INTEREST_RATE_MODEL = {
  optimalUtilization: 80, // 80%
  baseVariableRate: 0, // 0%
  variableSlope1: 4, // 4% per 100% utilization below optimal
  variableSlope2: 75, // 75% per 100% utilization above optimal
  stableSlope1: 0.5, // 0.5%
  stableSlope2: 75, // 75%
  baseStableOffset: 1, // 1%
  stableExcessOffset: 8, // 8%
  optimalStableToTotalDebtRatio: 20, // 20%
}

// RAY = 10^27 (Aave's internal unit for rates)
export const RAY = BigInt("1000000000000000000000000000")
export const HALF_RAY = RAY / BigInt(2)

// Calculate APY from ray rate
export function rayToAPY(rayRate: bigint): number {
  // Convert ray to percentage: (rayRate / RAY) * 100
  const rateAsNumber = Number(rayRate) / Number(RAY)
  return rateAsNumber * 100
}

// Calculate supply APY from liquidity rate
export function calculateSupplyAPY(liquidityRate: bigint): number {
  return rayToAPY(liquidityRate)
}

// Calculate borrow APY from variable borrow rate
export function calculateBorrowAPY(variableBorrowRate: bigint): number {
  return rayToAPY(variableBorrowRate)
}

// Get reserve by symbol
export function getLendingReserve(symbol: string): LendingReserve | undefined {
  return LENDING_RESERVES.find(r => r.symbol === symbol)
}

// Get reserve by address
export function getLendingReserveByAddress(address: Address): LendingReserve | undefined {
  return LENDING_RESERVES.find(r => r.address.toLowerCase() === address.toLowerCase())
}

// Format basis points to percentage string
export function basisPointsToPercent(bps: number): string {
  return (bps / 100).toFixed(2) + "%"
}

// Pool ABI - minimal for lending operations
export const POOL_ABI = [
  // Read functions
  {
    inputs: [],
    name: "getReservesList",
    outputs: [{ internalType: "address[]", name: "", type: "address[]" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "asset", type: "address" }],
    name: "getReserveData",
    outputs: [
      {
        components: [
          { components: [{ internalType: "uint256", name: "data", type: "uint256" }], internalType: "struct DataTypes.ReserveConfigurationMap", name: "configuration", type: "tuple" },
          { internalType: "uint128", name: "liquidityIndex", type: "uint128" },
          { internalType: "uint128", name: "currentLiquidityRate", type: "uint128" },
          { internalType: "uint128", name: "variableBorrowIndex", type: "uint128" },
          { internalType: "uint128", name: "currentVariableBorrowRate", type: "uint128" },
          { internalType: "uint128", name: "currentStableBorrowRate", type: "uint128" },
          { internalType: "uint40", name: "lastUpdateTimestamp", type: "uint40" },
          { internalType: "uint16", name: "id", type: "uint16" },
          { internalType: "address", name: "aTokenAddress", type: "address" },
          { internalType: "address", name: "stableDebtTokenAddress", type: "address" },
          { internalType: "address", name: "variableDebtTokenAddress", type: "address" },
          { internalType: "address", name: "interestRateStrategyAddress", type: "address" },
          { internalType: "uint128", name: "accruedToTreasury", type: "uint128" },
          { internalType: "uint128", name: "unbacked", type: "uint128" },
          { internalType: "uint128", name: "isolationModeTotalDebt", type: "uint128" },
        ],
        internalType: "struct DataTypes.ReserveData",
        name: "",
        type: "tuple",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "user", type: "address" }],
    name: "getUserAccountData",
    outputs: [
      { internalType: "uint256", name: "totalCollateralBase", type: "uint256" },
      { internalType: "uint256", name: "totalDebtBase", type: "uint256" },
      { internalType: "uint256", name: "availableBorrowsBase", type: "uint256" },
      { internalType: "uint256", name: "currentLiquidationThreshold", type: "uint256" },
      { internalType: "uint256", name: "ltv", type: "uint256" },
      { internalType: "uint256", name: "healthFactor", type: "uint256" },
    ],
    stateMutability: "view",
    type: "function",
  },
  // User configuration bitmap. The collateral bit of a reserve is `2 * id + 1` (`id` comes from getReserveData).
  {
    inputs: [{ internalType: "address", name: "user", type: "address" }],
    name: "getUserConfiguration",
    outputs: [
      {
        components: [{ internalType: "uint256", name: "data", type: "uint256" }],
        internalType: "struct DataTypes.UserConfigurationMap",
        name: "",
        type: "tuple",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  // Write functions
  {
    inputs: [
      { internalType: "address", name: "asset", type: "address" },
      { internalType: "uint256", name: "amount", type: "uint256" },
      { internalType: "address", name: "onBehalfOf", type: "address" },
      { internalType: "uint16", name: "referralCode", type: "uint16" },
    ],
    name: "supply",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { internalType: "address", name: "asset", type: "address" },
      { internalType: "uint256", name: "amount", type: "uint256" },
      { internalType: "address", name: "to", type: "address" },
    ],
    name: "withdraw",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { internalType: "address", name: "asset", type: "address" },
      { internalType: "uint256", name: "amount", type: "uint256" },
      { internalType: "uint256", name: "interestRateMode", type: "uint256" },
      { internalType: "uint16", name: "referralCode", type: "uint16" },
      { internalType: "address", name: "onBehalfOf", type: "address" },
    ],
    name: "borrow",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { internalType: "address", name: "asset", type: "address" },
      { internalType: "uint256", name: "amount", type: "uint256" },
      { internalType: "uint256", name: "interestRateMode", type: "uint256" },
      { internalType: "address", name: "onBehalfOf", type: "address" },
    ],
    name: "repay",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "nonpayable",
    type: "function",
  },
  // The "Use as collateral" switch.
  {
    inputs: [
      { internalType: "address", name: "asset", type: "address" },
      { internalType: "bool", name: "useAsCollateral", type: "bool" },
    ],
    name: "setUserUseReserveAsCollateral",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
] as const

// Price Oracle ABI
export const PRICE_ORACLE_ABI = [
  {
    inputs: [{ internalType: "address", name: "asset", type: "address" }],
    name: "getAssetPrice",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address[]", name: "assets", type: "address[]" }],
    name: "getAssetsPrices",
    outputs: [{ internalType: "uint256[]", name: "", type: "uint256[]" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "BASE_CURRENCY_UNIT",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const

// ERC20 ABI for token interactions
export const ERC20_ABI = [
  {
    inputs: [{ internalType: "address", name: "account", type: "address" }],
    name: "balanceOf",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      { internalType: "address", name: "spender", type: "address" },
      { internalType: "uint256", name: "amount", type: "uint256" },
    ],
    name: "approve",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { internalType: "address", name: "owner", type: "address" },
      { internalType: "address", name: "spender", type: "address" },
    ],
    name: "allowance",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "totalSupply",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const
