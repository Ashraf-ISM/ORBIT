import * as React from 'react';
import Link from 'next/link';
import { Lock, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils/cn';

export interface PermissionStateProps {
  kind: 'not_found' | 'forbidden' | 'plan_locked';
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function PermissionState({
  kind,
  title,
  description,
  action,
  className,
}: PermissionStateProps) {
  const isPlanLocked = kind === 'plan_locked';

  return (
    <Card className={cn('mx-auto max-w-lg', className)}>
      <CardContent className="flex flex-col items-center py-10 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          {isPlanLocked ? (
            <Lock className="h-5 w-5" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
        {isPlanLocked ? (
          <Badge variant="primary" className="mt-3">
            Upgrade plan
          </Badge>
        ) : null}
        <h2 className="mt-3 text-[1.125rem] font-semibold text-text-primary">{title}</h2>
        <p className="mt-1.5 text-[0.875rem] text-text-secondary">{description}</p>
        {action ? <div className="mt-5">{action}</div> : null}
      </CardContent>
    </Card>
  );
}

export interface PlanGateProps {
  allowed: boolean;
  featureName: string;
  description: string;
  children: React.ReactNode;
}

/**
 * UI plan gate driven by centralized `getEntitlements()` (server always re-checks on mutation).
 */
export function PlanGate({ allowed, featureName, description, children }: PlanGateProps) {
  if (allowed) return <>{children}</>;
  return (
    <PermissionState
      kind="plan_locked"
      title={`${featureName} is not included in your current plan`}
      description={description}
      action={
        <Link href="/settings/billing" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
          View plans &amp; billing
        </Link>
      }
    />
  );
}
