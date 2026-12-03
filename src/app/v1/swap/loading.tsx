import { Skeleton } from "@/components/ui/skeleton"

export default function SwapLoading() {
  return (
    <div className="flex justify-center p-4">
      <Skeleton className="h-[400px] w-full max-w-md rounded-lg" />
    </div>
  )
}
