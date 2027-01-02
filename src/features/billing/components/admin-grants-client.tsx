'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Gift,
  Pencil,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FieldError } from '@/components/shared/field-error';
import {
  GRANT_DURATION_OPTIONS,
  GRANT_PLAN_OPTIONS,
  type GrantDuration,
  type GrantPlanId,
} from '@/features/billing/domain/admin-grants';
import {
  grantComplimentaryPlanAction,
  revokeComplimentaryPlanAction,
} from '@/features/billing/server/actions';
import type { ManualGrantRecord } from '@/features/billing/server/admin-grants';
import { cn } from '@/lib/utils/cn';

export interface AdminGrantsClientProps {
  ownerEmail: string;
  adminClientReady: boolean;
  grants: ManualGrantRecord[];
}

export function AdminGrantsClient({
  ownerEmail,
  adminClientReady,
  grants,
}: AdminGrantsClientProps) {
  const router = useRouter();
  const formRef = React.useRef<HTMLFormElement | null>(null);

  const [email, setEmail] = React.useState('');
  const [planId, setPlanId] = React.useState<GrantPlanId>('pro');
  const [duration, setDuration] = React.useState<GrantDuration>('lifetime');
  const [note, setNote] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [formError, setFormError] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'inactive'>('all');
  const [revokeTarget, setRevokeTarget] = React.useState<ManualGrantRecord | null>(null);
  const [revoking, setRevoking] = React.useState(false);

  const activeGrants = grants.filter((g) => g.effectiveStatus === 'active');
  const activeProCount = activeGrants.filter((g) => g.planId === 'pro').length;
  const activePlusCount = activeGrants.filter((g) => g.planId === 'plus').length;

  const filteredGrants = grants.filter((g) => {
    if (statusFilter === 'active' && g.effectiveStatus !== 'active') return false;
    if (statusFilter === 'inactive' && g.effectiveStatus === 'active') return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      g.email.toLowerCase().includes(q) ||
      g.displayName.toLowerCase().includes(q) ||
      (g.reason ?? '').toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFieldErrors({ email: ['Enter a valid user email address.'] });
      return;
    }

    setSubmitting(true);
    const res = await grantComplimentaryPlanAction({
      email: trimmedEmail,
      planId,
      duration,
      note: note.trim(),
    });
    setSubmitting(false);

    if (!res.ok) {
      if (res.error.fieldErrors) {
        setFieldErrors(res.error.fieldErrors);
      }
      setFormError(res.error.message);
      toast.error(res.error.message);
      return;
    }

    const planLabel = res.data.planId === 'pro' ? 'Pro' : 'Plus';
    const expiryLabel = res.data.currentPeriodEnd
      ? `until ${res.data.currentPeriodEnd.slice(0, 10)}`
      : 'with lifetime access';
    toast.success(
      `${res.data.mode === 'updated' ? 'Updated' : 'Granted'} complimentary ${planLabel} to ${res.data.targetEmail} (${expiryLabel}).`,
    );
    setEmail('');
    setNote('');
    router.refresh();
  };

  const handleEditGrant = (grant: ManualGrantRecord) => {
    if (grant.email && grant.email.includes('@')) {
      setEmail(grant.email);
    }
    setPlanId(grant.planId === 'plus' ? 'plus' : 'pro');
    setDuration(grant.duration ?? (grant.currentPeriodEnd ? '90d' : 'lifetime'));
    setNote(grant.reason ?? '');
    setFieldErrors({});
    setFormError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    const res = await revokeComplimentaryPlanAction({ subscriptionId: revokeTarget.id });
    setRevoking(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Revoked complimentary access for ${revokeTarget.email}. They are now on Free.`);
    setRevokeTarget(null);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {!adminClientReady ? (
        <Card className="border-warning/40 bg-warning-soft/40">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-text-primary">
                Server admin key is not configured on this environment.
              </p>
              <p className="text-xs text-text-secondary">
                Add your Supabase server secret key to your local environment file or deployment
                environment variables, then restart the server to grant complimentary plans.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-text-secondary">Active Complimentary</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-text-primary">
                {activeGrants.length}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Gift className="h-5 w-5" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-text-secondary">Active Pro Grants</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-text-primary">
                {activeProCount}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success/15 text-success">
              <Crown className="h-5 w-5" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-text-secondary">Active Plus Grants</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-text-primary">
                {activePlusCount}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Grant Complimentary Plan Form */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-primary" aria-hidden="true" />
                Grant Complimentary Pro or Plus Access
              </CardTitle>
              <CardDescription className="mt-1">
                Give any registered ORBIT account full Pro or Plus features without payment. Changes
                apply immediately and are logged to the billing audit trail.
              </CardDescription>
            </div>
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Owner Only
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          <form ref={formRef} onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[10px] border border-danger/40 bg-danger-soft/40 p-3 text-xs text-danger"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            {/* Recipient Email */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="grant-email"
                  className="text-sm font-medium text-text-primary"
                >
                  User email address
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(ownerEmail);
                    setFieldErrors({});
                    setFormError(null);
                  }}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Use my email ({ownerEmail})
                </button>
              </div>
              <Input
                id="grant-email"
                type="email"
                required
                placeholder="friend@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email?.length)}
                aria-describedby={fieldErrors.email?.length ? 'grant-email-error' : 'grant-email-hint'}
              />
              <FieldError id="grant-email-error" messages={fieldErrors.email} />
              <p id="grant-email-hint" className="text-xs text-text-tertiary">
                The recipient must already have signed up in ORBIT with this email.
              </p>
            </div>

            {/* Plan Selection */}
            <div className="space-y-2">
              <span className="block text-sm font-medium text-text-primary">Plan tier</span>
              <div className="grid gap-3 sm:grid-cols-2">
                {GRANT_PLAN_OPTIONS.map((opt) => {
                  const selected = planId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPlanId(opt.id)}
                      aria-pressed={selected}
                      className={cn(
                        'rounded-[12px] border p-3.5 text-left transition-all',
                        selected
                          ? 'border-primary bg-primary/10 shadow-xs'
                          : 'border-border bg-surface-sunken/40 hover:border-primary/40',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-text-primary">
                          ORBIT {opt.label}
                        </span>
                        {selected ? (
                          <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-text-secondary">{opt.summary}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration Selection */}
            <div className="space-y-2">
              <span className="block text-sm font-medium text-text-primary">Access duration</span>
              <div className="flex flex-wrap gap-2">
                {GRANT_DURATION_OPTIONS.map((opt) => {
                  const selected = duration === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDuration(opt.id)}
                      aria-pressed={selected}
                      className={cn(
                        'rounded-[10px] border px-3.5 py-2 text-xs font-medium transition-all',
                        selected
                          ? 'border-primary bg-primary text-white shadow-xs'
                          : 'border-border bg-surface-sunken/40 text-text-secondary hover:border-primary/40 hover:text-text-primary',
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Internal Note */}
            <div className="space-y-1.5">
              <label htmlFor="grant-note" className="text-sm font-medium text-text-primary">
                Internal note <span className="text-xs font-normal text-text-tertiary">(optional)</span>
              </label>
              <Input
                id="grant-note"
                type="text"
                maxLength={240}
                placeholder="e.g., Family account, Founding tester, Partner access"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                aria-invalid={Boolean(fieldErrors.note?.length)}
                aria-describedby={fieldErrors.note?.length ? 'grant-note-error' : undefined}
              />
              <FieldError id="grant-note-error" messages={fieldErrors.note} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-text-tertiary">
                No payment is collected. Paid Razorpay/Stripe subscriptions are protected from
                accidental overwrite.
              </p>
              <Button type="submit" disabled={!adminClientReady || submitting}>
                <Gift className="h-4 w-4" aria-hidden="true" />
                {submitting
                  ? 'Granting access…'
                  : `Grant ${planId === 'pro' ? 'Pro' : 'Plus'} (Free)`}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Existing Complimentary Grants */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Complimentary Grants ({grants.length})</CardTitle>
            <CardDescription>
              Users granted Plus or Pro access manually without payment.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-tertiary"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search email or note…"
                aria-label="Search complimentary grants"
                className="h-9 w-48 pl-8 text-xs sm:w-56"
              />
            </div>
            <div className="inline-flex rounded-[10px] border border-border bg-surface-sunken p-0.5 text-xs">
              {(['all', 'active', 'inactive'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={cn(
                    'rounded-[8px] px-2.5 py-1 font-medium capitalize',
                    statusFilter === tab
                      ? 'bg-surface text-text-primary shadow-xs'
                      : 'text-text-secondary',
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filteredGrants.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-border p-6 text-center text-sm text-text-secondary">
              {grants.length === 0
                ? 'No complimentary plans granted yet. Use the form above to give any user free Pro or Plus access.'
                : 'No complimentary grants match your filter.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredGrants.map((grant) => (
                <div
                  key={grant.id}
                  className="flex flex-col justify-between gap-3 rounded-[12px] border border-border bg-surface-sunken/30 p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold text-text-primary">
                        {grant.displayName}
                      </span>
                      <span className="truncate text-xs text-text-secondary">{grant.email}</span>
                      <Badge variant={grant.planId === 'pro' ? 'success' : 'default'}>
                        {grant.planId.toUpperCase()}
                      </Badge>
                      <Badge
                        variant={
                          grant.effectiveStatus === 'active'
                            ? 'success'
                            : grant.effectiveStatus === 'expired'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {grant.effectiveStatus}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-secondary">
                      {grant.currentPeriodEnd
                        ? `Valid until ${grant.currentPeriodEnd.slice(0, 10)}`
                        : 'Lifetime access (no expiry)'}
                      {grant.reason ? ` · Note: ${grant.reason}` : ''}
                      {grant.grantedByEmail ? ` · By ${grant.grantedByEmail}` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {grant.email.includes('@') ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleEditGrant(grant)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        {grant.effectiveStatus === 'active' ? 'Edit' : 'Re-grant'}
                      </Button>
                    ) : null}
                    {grant.effectiveStatus === 'active' ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setRevokeTarget(grant)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Revoke complimentary plan?"
        description={
          revokeTarget
            ? `${revokeTarget.email} will immediately return to the Free plan. None of their finance records, notes, vault files, or tasks will be deleted.`
            : ''
        }
        confirmLabel="Revoke to Free"
        destructive
        isLoading={revoking}
        onConfirm={handleConfirmRevoke}
      />
    </div>
  );
}

