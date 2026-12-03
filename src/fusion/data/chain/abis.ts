/**
 * ABIs for the write plans. Human readable, parsed once by viem.
 *
 * `POOL_ABI` in `src/config/lending.ts` has no `setUserUseReserveAsCollateral` and no `getUserConfiguration`.
 * They live here, so the collateral switch works without a change in `src/config`.
 */
import { parseAbi } from "viem"

export const erc20Abi = parseAbi([
  "function balanceOf(address account) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
])

/** WMON: `deposit` wraps (payable), `withdraw` unwraps. 1 to 1. */
export const wmonAbi = parseAbi(["function deposit() payable", "function withdraw(uint256 wad)"])

/** DexAggregator. `swapWithBestRoute` has no recipient argument: the output goes to `msg.sender`. */
export const aggregatorAbi = parseAbi([
  "function swapWithBestRoute(address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOutMin, uint256 deadline) returns (uint256 amountOut, uint256 priceImpactBPS)",
  "event SwapExecuted(address indexed user, address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut, address router, uint256 priceImpactBPS)",
])

/** Aave v3.0 style pool: the write functions and the two reads that `POOL_ABI` lacks. */
export const poolAbi = parseAbi([
  "function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode)",
  "function withdraw(address asset, uint256 amount, address to) returns (uint256)",
  "function borrow(address asset, uint256 amount, uint256 interestRateMode, uint16 referralCode, address onBehalfOf)",
  "function repay(address asset, uint256 amount, uint256 interestRateMode, address onBehalfOf) returns (uint256)",
  "function setUserUseReserveAsCollateral(address asset, bool useAsCollateral)",
  "function getUserAccountData(address user) view returns (uint256 totalCollateralBase, uint256 totalDebtBase, uint256 availableBorrowsBase, uint256 currentLiquidationThreshold, uint256 ltv, uint256 healthFactor)",
  "function getUserConfiguration(address user) view returns ((uint256 data))",
])

/** Variable rate. The only borrow rate Gwei offers. */
export const VARIABLE_RATE_MODE = BigInt(2)
