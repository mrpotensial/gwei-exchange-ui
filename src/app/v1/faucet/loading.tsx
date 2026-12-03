import { Skeleton } from "@/components/ui/skeleton"

export default function FaucetLoading() {
  return (
    <div className="space-y-4 p-4 max-w-4xl mx-auto">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-40 rounded-lg" />
        ))}
      </div>
    </div>
  )
}
