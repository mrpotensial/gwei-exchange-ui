import { env } from "@/env.mjs";
import { sepolia } from "viem/chains";

// Multicall3 contract address (standard across all EVM chains)
const MULTICALL3_ADDRESS = "0xcA11bde05977b3631167028862bE2a173976CA11" as const;

// Custom chain for Monad Mainnet
const monadMainnetChain = {
  id: 143,
  name: "Monad",
  network: "monad",
  nativeCurrency: {
    name: "Monad",
    symbol: "MON",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ["https://rpc.monad.xyz"],
      webSocket: ["wss://rpc.monad.xyz"],
    },
  },
  blockExplorers: {
    default: { name: "Monad Vision", url: "https://monadvision.com" },
    monadScan: { name: "MonadScan", url: "https://monadscan.com" },
    socialScan: { name: "SocialScan", url: "https://monad.socialscan.io" },
  },
  contracts: {
    multicall3: {
      address: MULTICALL3_ADDRESS,
    },
  },
  testnet: false,
};

// Custom chain for Monad Testnet
const monadTestnetChain = {
  id: 10143,
  name: "Monad Testnet",
  network: "monad-testnet",
  nativeCurrency: {
    name: "Monad",
    symbol: "MON",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ["https://testnet-rpc.monad.xyz"],
      webSocket: ["wss://testnet-rpc.monad.xyz"],
    },
  },
  blockExplorers: {
    default: { name: "Monad Explorer", url: "https://testnet.monadexplorer.com" },
    socialScan: { name: "SocialScan", url: "https://monad-testnet.socialscan.io" },
  },
  contracts: {
    multicall3: {
      address: MULTICALL3_ADDRESS,
    },
  },
  testnet: true,
};

export const networks = {
  sepolia: {
    chain: sepolia,
    viemChain: sepolia,
    // Use RPC proxy instead of direct Alchemy URL (SECURITY FIX)
    rpcUrl: "/api/rpc",
    webSocketUrl: "/api/rpc/ws", // WebSocket proxy (fallback to HTTP)
    bundlerUrl: "/api/bundler/sepolia", // Proxy bundler requests too
    explorerUrl: "https://sepolia.etherscan.io",
    displayName: "Ethereum (Sepolia)",
    unit: "ETH",
    isTestnet: true,
  },
  "monad-mainnet": {
    chain: monadMainnetChain,
    viemChain: monadMainnetChain,
    rpcUrl: "/api/rpc",
    webSocketUrl: "/api/rpc/ws",
    bundlerUrl: "/api/bundler/monad-mainnet",
    explorerUrl: "https://monadscan.com",
    displayName: "Monad",
    unit: "MON",
    isTestnet: false,
  },
  "monad-testnet": {
    chain: monadTestnetChain,
    viemChain: monadTestnetChain,
    rpcUrl: "/api/rpc",
    webSocketUrl: "/api/rpc/ws",
    bundlerUrl: "/api/bundler/monad-testnet",
    explorerUrl: "https://testnet.monadexplorer.com",
    displayName: "Monad Testnet",
    unit: "MON",
    isTestnet: true,
  },
} as const;

export type NetworkKey = keyof typeof networks;

// Keep backward compatibility - "monad" maps to testnet by default
export const DEFAULT_NETWORK: NetworkKey = (() => {
  const envNetwork = env.NEXT_PUBLIC_NETWORK;
  if (envNetwork === "monad") return "monad-testnet"; // backward compatibility
  if (envNetwork === "mainnet") return "monad-mainnet";
  if (envNetwork === "testnet") return "monad-testnet";
  if (envNetwork && envNetwork in networks) return envNetwork as NetworkKey;
  // Owner decision (2026-10-07): the app is set up for Mainnet. Gwei contracts exist on chain 143 only.
  return "monad-mainnet";
})();

// Helper to get network by chain ID
export function getNetworkByChainId(chainId: number): NetworkKey | null {
  for (const [key, config] of Object.entries(networks)) {
    if (config.chain.id === chainId) return key as NetworkKey;
  }
  return null;
}

// Get all Monad networks for switcher
export const monadNetworks = ["monad-mainnet", "monad-testnet"] as const;
export type MonadNetworkKey = typeof monadNetworks[number];
