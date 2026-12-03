import { Skeleton } from "@/components/ui/skeleton"

export default function PortfolioLoading() {
  return (
    <main className="container mx-auto p-0 sm:p-4">
      <div className="grid grid-cols-12 gap-2 md:gap-4">
        {/* Wallet Card Skeleton */}
        <div className="col-span-12 lg:col-span-8">
          <Skeleton className="h-48 w-full" />
        </div>

        {/* Stats Cards Skeleton */}
        <div className="col-span-12 lg:col-span-4 space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>

        {/* Portfolio Charts Skeleton */}
        <div className="col-span-12 md:col-span-6">
          <Skeleton className="h-[400px] w-full" />
        </div>
        <div className="col-span-12 md:col-span-6">
          <Skeleton className="h-[400px] w-full" />
        </div>

        {/* Balances & Positions Table Skeleton */}
        <div className="col-span-12">
          <div className="space-y-4 rounded-lg border p-4">
            <Skeleton className="h-10 w-64" />
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
