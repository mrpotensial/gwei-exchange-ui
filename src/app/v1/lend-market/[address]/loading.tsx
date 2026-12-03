import { Skeleton } from "@/components/ui/skeleton"

export default function LendingPairLoading() {
  return (
    <div className="container mx-auto space-y-4 p-4">
      {/* Pair Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Charts and Info */}
        <div className="space-y-4 lg:col-span-8">
          {/* Stats Cards */}
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>

          {/* Interest Rate Chart */}
          <div className="rounded-lg border p-4">
            <Skeleton className="mb-4 h-6 w-48" />
            <Skeleton className="h-[300px] w-full" />
          </div>
        </div>

        {/* Right: Lend/Borrow Form */}
        <div className="lg:col-span-4">
          <div className="space-y-4 rounded-lg border p-4">
            {/* Tabs */}
            <div className="flex gap-2">
              <Skeleton className="h-10 flex-1" />
              <Skeleton className="h-10 flex-1" />
            </div>

            {/* Form Fields */}
            <div className="space-y-4">
              <div className="space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-12 w-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-12 w-full" />
              </div>

              {/* Stats */}
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
              </div>
            </div>

            {/* Action Button */}
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
      </div>

      {/* Activity Table */}
      <div className="rounded-lg border p-4">
        <Skeleton className="mb-4 h-6 w-32" />
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </div>
  )
}
