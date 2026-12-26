import { Skeleton } from '@/components/ui/skeleton';

export default function AiLoading() {
  return (
    <div className="space-y-6" aria-label="Loading ORBIT AI">
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-24 rounded-[14px] lg:col-span-2" />
        <Skeleton className="h-24 rounded-[14px]" />
      </div>
      <div className="grid gap-6 lg:grid-cols-4">
        <Skeleton className="h-80 rounded-[14px] lg:col-span-1" />
        <Skeleton className="h-80 rounded-[14px] lg:col-span-3" />
      </div>
    </div>
  );
}
