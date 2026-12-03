import { Skeleton } from "@/components/ui/skeleton"

export default function SpotLoading() {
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
        <Skeleton className="h-10 w-32" />
      </div>

      {/* Main Trading Layout */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Chart */}
        <div className="lg:col-span-8">
          <div className="rounded-lg border p-4">
            <Skeleton className="mb-4 h-8 w-48" />
            <Skeleton className="h-[60vh] w-full" />
          </div>
        </div>

        {/* Right: Trading Form */}
        <div className="lg:col-span-4">
          <div className="space-y-4 rounded-lg border p-4">
            {/* Tabs */}
            <div className="flex gap-2">
              <Skeleton className="h-10 flex-1" />
              <Skeleton className="h-10 flex-1" />
            </div>

            {/* Form Fields */}
            <div className="space-y-4">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>

            {/* Action Button */}
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
      </div>

      {/* Order Book / Trades */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border p-4">
          <Skeleton className="mb-4 h-6 w-32" />
          <div className="space-y-2">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="flex justify-between">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border p-4">
          <Skeleton className="mb-4 h-6 w-32" />
          <div className="space-y-2">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="flex justify-between">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
