import { Skeleton } from '@/components/ui/skeleton';

export default function SettingsLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading settings">
      <Skeleton className="h-44 w-full rounded-[18px]" />
      <Skeleton className="h-36 w-full rounded-[18px]" />
    </div>
  );
}
