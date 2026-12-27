import { Skeleton } from '@/components/ui/skeleton';

export default function VaultLoading() {
  return (
    <div className="grid gap-6 lg:grid-cols-12" aria-busy="true" aria-label="Loading vault">
      <Skeleton className="h-64 w-full rounded-[18px] lg:col-span-3" />
      <div className="space-y-4 lg:col-span-9">
        <Skeleton className="h-14 w-full rounded-[16px]" />
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Skeleton className="h-36 w-full rounded-[18px]" />
          <Skeleton className="h-36 w-full rounded-[18px]" />
        </div>
      </div>
    </div>
  );
}
