import Link from 'next/link';
import { PermissionState } from '@/components/shared/permission-state';

export default function NotFound() {
  return (
    <div className="orbit-ambient-canvas min-h-dvh">
      <main className="mx-auto flex min-h-dvh max-w-xl items-center justify-center p-6">
        <PermissionState
          kind="not_found"
          title="Page not found"
          description="The page or record you requested does not exist or you do not have access to it."
          action={
            <Link
              href="/"
              className="orbit-btn-primary inline-flex min-h-10 items-center justify-center rounded-[11px] px-4 text-[0.875rem] font-medium"
            >
              Back to ORBIT
            </Link>
          }
        />
      </main>
    </div>
  );
}
