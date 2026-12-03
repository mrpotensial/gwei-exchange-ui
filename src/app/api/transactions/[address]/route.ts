import { NextRequest, NextResponse } from "next/server"
import { Address, getAddress } from "viem"
import { env } from "@/env.mjs"
import { resolveNetwork } from "../../_lib/network"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const { address: rawAddress } = await params
    const address = rawAddress as Address
    const searchParams = req.nextUrl.searchParams
    // Accepts monad-mainnet, monad-testnet, mainnet, testnet, monad (v1 name for testnet) and sepolia.
    const network = resolveNetwork(searchParams.get("network"))
    if (!network) {
      return NextResponse.json(
        { error: "Unsupported network" },
        { status: 400 }
      )
    }

    // Validate address
    try {
      getAddress(address)
    } catch {
      return NextResponse.json(
        { error: "Invalid address" },
        { status: 400 }
      )
    }

    // For Monad networks (mainnet and testnet)
    if (network === "monad-mainnet" || network === "monad-testnet") {
      // NOTE: Monad explorer (https://monad-testnet.socialscan.io) does not provide
      // a public transaction list API endpoint. We return empty transactions for now.
      //
      // Possible future solutions:
      // 1. Use RPC eth_getLogs to fetch Transfer events
      // 2. Index transactions via a custom backend service
      // 3. Wait for Monad to provide official explorer API
      return NextResponse.json({
        transactions: [],
        // Include metadata to indicate this is expected behavior
        meta: {
          network,
          note: "Transaction history is not available for Monad networks yet"
        }
      })
    }

    // For Sepolia, use Alchemy API (server-side)
    const alchemyKey = env.ALCHEMY_API_KEY
    const alchemyUrl = `https://eth-sepolia.g.alchemy.com/v2/${alchemyKey}`

    // Fetch transfers from and to the address
    const [sentResponse, receivedResponse] = await Promise.all([
      fetch(alchemyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "alchemy_getAssetTransfers",
          params: [{
            fromAddress: address,
            category: ["external", "internal", "erc20"],
            withMetadata: true,
            maxCount: "0x32", // 50 transactions
          }],
        }),
      }),
      fetch(alchemyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "alchemy_getAssetTransfers",
          params: [{
            toAddress: address,
            category: ["external", "internal", "erc20"],
            withMetadata: true,
            maxCount: "0x32",
          }],
        }),
      }),
    ])

    const [sentData, receivedData] = await Promise.all([
      sentResponse.json(),
      receivedResponse.json(),
    ])

    const transactions = [
      ...(sentData.result?.transfers || []).map((tx: any) => ({
        hash: tx.hash,
        blockNumber: parseInt(tx.blockNum, 16),
        from: tx.from,
        to: tx.to,
        value: tx.value || "0",
        status: "sent",
        timestamp: tx.metadata?.blockTimestamp || new Date().toISOString(),
      })),
      ...(receivedData.result?.transfers || []).map((tx: any) => ({
        hash: tx.hash,
        blockNumber: parseInt(tx.blockNum, 16),
        from: tx.from,
        to: tx.to,
        value: tx.value || "0",
        status: "received",
        timestamp: tx.metadata?.blockTimestamp || new Date().toISOString(),
      })),
    ]

    // Sort by block number descending
    transactions.sort((a, b) => b.blockNumber - a.blockNumber)

    return NextResponse.json(
      { transactions },
      {
        headers: {
          "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30",
        },
      }
    )
  } catch (error) {
    console.error("Error fetching transactions:", error)
    return NextResponse.json(
      { error: "Failed to fetch transactions" },
      { status: 500 }
    )
  }
}

// Note: Cannot use Edge Runtime - uses server-side fetch which may fail in Edge
