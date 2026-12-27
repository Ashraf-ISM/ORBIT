import { Skeleton } from '@/components/ui/skeleton';

export default function PlannerLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading planner">
      <Skeleton className="h-14 w-full rounded-[16px]" />
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-72 w-full rounded-[18px] lg:col-span-8" />
        <Skeleton className="h-72 w-full rounded-[18px] lg:col-span-4" />
      </div>
    </div>
  );
}
