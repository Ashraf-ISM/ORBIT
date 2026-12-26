import { Skeleton } from '@/components/ui/skeleton';

export default function JournalLoading() {
  return (
    <div className="space-y-4" aria-label="Loading private journal">
      <Skeleton className="h-12 rounded-[14px]" />
      <Skeleton className="h-28 rounded-[14px]" />
      <Skeleton className="h-28 rounded-[14px]" />
      <Skeleton className="h-28 rounded-[14px]" />
    </div>
  );
}
