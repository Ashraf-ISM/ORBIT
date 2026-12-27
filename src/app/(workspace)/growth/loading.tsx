import { Skeleton } from '@/components/ui/skeleton';

export default function GrowthLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading growth">
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-64 w-full rounded-[18px] lg:col-span-8" />
        <Skeleton className="h-64 w-full rounded-[18px] lg:col-span-4" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-36 w-full rounded-[18px]" />
        <Skeleton className="h-36 w-full rounded-[18px]" />
      </div>
    </div>
  );
}
