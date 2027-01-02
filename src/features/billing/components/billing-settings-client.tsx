'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  ExternalLink,
  Gift,
  Receipt,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { UsageMeter } from '@/components/shared/usage-meter';
import { MoneyText } from '@/components/shared/money-text';
import {
  cancelSubscriptionAction,
  startCheckoutAction,
  verifyCheckoutHintAction,
} from '@/features/billing/server/actions';
import { computeAnnualSavingsPct } from '@/features/billing/domain/pricing';
import type { OverQuotaPolicyState } from '@/features/billing/domain/state-machine';
import type {
  PaymentRow,
  PublicPricingPlan,
  SubscriptionRow,
} from '@/features/billing/server/queries';
import type { PlanId, SubscriptionStatus } from '@/types/database';
import { cn } from '@/lib/utils/cn';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface BillingSettingsClientProps {
  userEmail: string;
  userName: string;
  isOwnerAdmin?: boolean;
  razorpayConfigured: boolean;
  effectivePlanId: PlanId;
  effectiveStatus: SubscriptionStatus;
  plans: PublicPricingPlan[];
  currentSubscription: SubscriptionRow | null;
  payments: PaymentRow[];
  usage: {
    aiMessagesUsed: number;
    aiMessagesLimit: number | null;
    aiDocsUsed: number;
    aiDocsLimit: number | null;
    csvRowsUsed: number;
    csvRowsLimit: number | null;
    activeAccountsCount: number;
    accountsLimit: number | null;
    storageUsedBytes: number;
    storageLimitBytes: number | null;
  };
  overQuota: OverQuotaPolicyState;
}

const PLAN_LABELS: Record<PlanId, string> = {
  free: 'Free',
  plus: 'Plus',
  pro: 'Pro',
};

export function BillingSettingsClient(props: BillingSettingsClientProps) {
  const router = useRouter();
  const [interval, setInterval] = React.useState<'month' | 'year'>('month');
  const [busyPriceId, setBusyPriceId] = React.useState<string | null>(null);
  const [activatingNotice, setActivatingNotice] = React.useState(false);
  const [polling, setPolling] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);

  const pollBillingStatus = async () => {
    setPolling(true);
    try {
      const res = await fetch('/api/billing/status', { cache: 'no-store' });
      const json = (await res.json()) as {
        ok?: boolean;
        planId?: PlanId;
        latestSubscription?: { status?: string } | null;
      };
      if (json.ok && json.latestSubscription?.status === 'active') {
        setActivatingNotice(false);
        toast.success(`Subscription active on ${PLAN_LABELS[json.planId ?? 'plus']} plan!`);
      } else {
        toast.info('Waiting for verified payment webhook from Razorpay…');
      }
      router.refresh();
    } catch {
      toast.error('Could not check billing status.');
    } finally {
      setPolling(false);
    }
  };

  const handleStartCheckout = async (priceId: string) => {
    setBusyPriceId(priceId);
    const res = await startCheckoutAction({ priceId });
    setBusyPriceId(null);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    const checkout = res.data;
    if (checkout.requiresMandateReauth) {
      toast.info(
        'Please authorize the updated UPI Autopay / card mandate in Razorpay Checkout.',
      );
    }

    const scriptReady = await loadRazorpayCheckoutScript();
    if (scriptReady && window.Razorpay && checkout.razorpayKeyId) {
      const rzp = new window.Razorpay({
        key: checkout.razorpayKeyId,
        subscription_id: checkout.providerSubscriptionId,
        name: 'ORBIT',
        description: `ORBIT ${checkout.planName} (${checkout.interval === 'year' ? 'Annual' : 'Monthly'})`,
        prefill: {
          name: props.userName,
          email: props.userEmail,
        },
        handler: async (response: {
          razorpay_payment_id?: string;
          razorpay_subscription_id?: string;
          razorpay_signature?: string;
        }) => {
          setActivatingNotice(true);
          if (
            response.razorpay_payment_id &&
            response.razorpay_subscription_id &&
            response.razorpay_signature
          ) {
            await verifyCheckoutHintAction({
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySubscriptionId: response.razorpay_subscription_id,
              razorpaySignature: response.razorpay_signature,
            });
          }
          toast.info(
            'Payment received — activating your plan as soon as Razorpay’s verified webhook arrives.',
          );
          void pollBillingStatus();
        },
      });
      rzp.open();
      return;
    }

    // Fallback to hosted Razorpay short_url if Checkout JS could not load
    if (checkout.shortUrl) {
      window.open(checkout.shortUrl, '_blank', 'noopener,noreferrer');
      setActivatingNotice(true);
      toast.info('Complete payment in the Razorpay window, then click Refresh status.');
    } else {
      toast.info('Subscription created. Refresh status once payment authorization finishes.');
    }
    router.refresh();
  };

  const handleCancelSubscription = async () => {
    if (!props.currentSubscription) return;
    setCancelling(true);
    const res = await cancelSubscriptionAction({ subscriptionId: props.currentSubscription.id });
    setCancelling(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setCancelOpen(false);
    toast.success(
      res.data.currentPeriodEnd
        ? `Subscription cancelled. Paid access continues until ${res.data.currentPeriodEnd.slice(0, 10)}.`
        : 'Subscription cancelled.',
    );
    router.refresh();
  };

  const sub = props.currentSubscription;
  const isComplimentaryActive =
    sub !== null &&
    sub.provider === 'manual' &&
    props.effectivePlanId !== 'free' &&
    ['active', 'trialing'].includes(sub.status);
  const canCancel =
    sub !== null &&
    sub.provider !== 'manual' &&
    ['active', 'trialing', 'past_due', 'pending'].includes(sub.status);
  const storageUsedMb = Math.round((props.usage.storageUsedBytes / (1024 * 1024)) * 10) / 10;
  const storageLimitMb =
    props.usage.storageLimitBytes !== null
      ? Math.round((props.usage.storageLimitBytes / (1024 * 1024)) * 10) / 10
      : null;

  const plusPlan = props.plans.find((p) => p.id === 'plus');
  const annualSavingsPct =
    plusPlan?.monthlyPrice && plusPlan?.annualPrice
      ? computeAnnualSavingsPct(plusPlan.monthlyPrice.amount, plusPlan.annualPrice.amount)
      : 17;

  return (
    <div className="space-y-6">
      {/* Over-Quota Graceful Downgrade Banner (§6) */}
      {props.overQuota.isOverStorageQuota || props.overQuota.isOverAccountsLimit ? (
        <Card className="border-warning/40 bg-warning-soft/40">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-text-primary">
                Usage is at or above your current plan limit — none of your data is deleted.
              </p>
              <p className="text-xs text-text-secondary">
                {props.overQuota.isOverStorageQuota
                  ? 'New Vault document uploads are paused until you upgrade or free space; all existing files remain readable, downloadable, and deletable. '
                  : ''}
                {props.overQuota.isOverAccountsLimit
                  ? 'Creating additional active Finance accounts is paused while existing accounts remain fully usable.'
                  : ''}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Current Subscription Card */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary" aria-hidden="true" />
                Current Plan: {PLAN_LABELS[props.effectivePlanId]}
              </CardTitle>
              <Badge
                variant={
                  props.effectiveStatus === 'active' || props.effectiveStatus === 'trialing'
                    ? 'success'
                    : props.effectiveStatus === 'past_due'
                      ? 'warning'
                      : 'default'
                }
              >
                {sub?.status === 'pending' && sub.authenticated_at
                  ? 'Mandate authorized · Activating'
                  : isComplimentaryActive
                    ? 'Complimentary'
                    : sub?.status ?? props.effectiveStatus}
              </Badge>
            </div>
            <CardDescription className="mt-1">
              {isComplimentaryActive
                ? 'Complimentary plan access granted directly by the ORBIT administrator — no payment required.'
                : 'Entitlements are resolved exclusively on the server via verified webhooks — never trusted from client callbacks.'}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {props.isOwnerAdmin ? (
              <Link
                href="/settings/admin"
                className={buttonVariants({ variant: 'primary', size: 'sm' })}
              >
                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                Owner Grants
              </Link>
            ) : null}
            <Link href="/pricing" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              Compare plans
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={polling}
              onClick={() => void pollBillingStatus()}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', polling && 'animate-spin')} aria-hidden="true" />
              Refresh status
            </Button>
            {canCancel ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setCancelOpen(true)}
              >
                Cancel subscription
              </Button>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          {activatingNotice || (sub && sub.status === 'pending') ? (
            <div className="flex items-start gap-2.5 rounded-[10px] border border-primary/30 bg-primary-soft/40 p-3 text-xs text-text-primary">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-medium">
                  {sub?.authenticated_at
                    ? 'UPI Autopay / card mandate authorized — waiting for Razorpay capture confirmation'
                    : 'Waiting for verified payment webhook…'}
                </p>
                <p className="mt-0.5 text-text-secondary">
                  Your plan upgrades automatically within seconds of Razorpay’s signed webhook.
                  Click Refresh status above if needed.
                </p>
              </div>
            </div>
          ) : null}

          {sub && sub.status === 'past_due' ? (
            <div className="rounded-[10px] border border-warning/40 bg-warning-soft/40 p-3 text-xs text-warning">
              Your latest renewal payment did not complete. A 7-day grace window keeps your{' '}
              <strong>{PLAN_LABELS[sub.plan_id]}</strong> features active while Razorpay retries.
            </div>
          ) : null}

          {sub && sub.status === 'cancelled' && sub.cancel_at_period_end && sub.current_period_end ? (
            <div className="rounded-[10px] border border-border bg-surface-sunken p-3 text-xs text-text-secondary">
              Cancellation scheduled. You retain full <strong>{PLAN_LABELS[sub.plan_id]}</strong>{' '}
              access until{' '}
              <strong className="text-text-primary">{sub.current_period_end.slice(0, 10)}</strong>,
              with no further renewals.
            </div>
          ) : null}

          {isComplimentaryActive ? (
            <div className="flex items-start gap-2.5 rounded-[10px] border border-success/35 bg-success/10 p-3 text-xs text-text-primary">
              <Gift className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <p>
                Complimentary <strong>{PLAN_LABELS[props.effectivePlanId]}</strong> access is active
                with no payment or recurring charges ·{' '}
                {sub.current_period_end ? (
                  <>
                    Valid until{' '}
                    <strong className="text-text-primary">
                      {sub.current_period_end.slice(0, 10)}
                    </strong>
                    .
                  </>
                ) : (
                  <strong className="text-text-primary">Lifetime access.</strong>
                )}
              </p>
            </div>
          ) : null}

          {sub && sub.provider !== 'manual' && sub.status === 'active' && sub.current_period_end ? (
            <p className="flex items-center gap-2 text-xs text-text-secondary">
              <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
              Active recurring subscription · Next renewal on{' '}
              <strong className="text-text-primary">{sub.current_period_end.slice(0, 10)}</strong>.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* Usage & Quota Meters */}
      <Card>
        <CardHeader>
          <CardTitle>Current Usage &amp; Quotas</CardTitle>
          <CardDescription>
            Monthly quotas reset on the 1st of each UTC month; storage and account limits are
            computed live from your records.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <UsageMeter
            label="ORBIT AI Messages (month)"
            used={props.usage.aiMessagesUsed}
            limit={props.usage.aiMessagesLimit}
            unit="msgs"
          />
          <UsageMeter
            label="Document AI Actions (month)"
            used={props.usage.aiDocsUsed}
            limit={props.usage.aiDocsLimit}
            unit="docs"
          />
          <UsageMeter
            label="CSV Import Rows (month)"
            used={props.usage.csvRowsUsed}
            limit={props.usage.csvRowsLimit}
            unit="rows"
          />
          <UsageMeter
            label="Active Finance Accounts"
            used={props.usage.activeAccountsCount}
            limit={props.usage.accountsLimit}
            unit="accounts"
          />
          <div className="sm:col-span-2">
            <UsageMeter
              label="Private Vault Storage"
              used={storageUsedMb}
              limit={storageLimitMb}
              unit="MB"
            />
          </div>
        </CardContent>
      </Card>

      {/* Upgrade / Plan Selection */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Upgrade or Switch Plan</CardTitle>
            <CardDescription>
              Powered by Razorpay Subscriptions (UPI Autopay &amp; cards).
            </CardDescription>
          </div>
          <div className="inline-flex rounded-[10px] border border-border bg-surface-sunken p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setInterval('month')}
              className={cn(
                'rounded-[8px] px-3 py-1 font-medium',
                interval === 'month' ? 'bg-surface text-text-primary shadow-xs' : 'text-text-secondary',
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval('year')}
              className={cn(
                'rounded-[8px] px-3 py-1 font-medium',
                interval === 'year' ? 'bg-surface text-text-primary shadow-xs' : 'text-text-secondary',
              )}
            >
              Annual (-{annualSavingsPct}%)
            </button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!props.razorpayConfigured && !isComplimentaryActive ? (
            <div className="rounded-[10px] border border-warning/40 bg-warning-soft/40 p-3 text-xs text-warning">
              <strong>Paid checkout is not enabled on this environment yet:</strong> payment
              gateway credentials and Razorpay plan IDs have not been activated by the workspace
              administrator. You can continue exploring ORBIT on the Free tier in the meantime.
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            {props.plans
              .filter((p) => p.id !== 'free')
              .map((plan) => {
                const price = interval === 'year' ? plan.annualPrice : plan.monthlyPrice;
                const isCurrent = props.effectivePlanId === plan.id && sub?.status === 'active';
                return (
                  <div
                    key={plan.id}
                    className="flex flex-col justify-between gap-4 rounded-[12px] border border-border bg-surface-sunken/30 p-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-semibold text-text-primary">{plan.name}</h3>
                        {isCurrent ? <Badge variant="success">Current</Badge> : null}
                      </div>
                      <p className="text-xs text-text-secondary">{plan.description}</p>
                      {price ? (
                        <p className="pt-1 text-2xl font-semibold tabular-nums text-text-primary">
                          <MoneyText amount={price.amount} currency={price.currency} />
                          <span className="text-xs font-normal text-text-secondary">
                            {' '}
                            / {interval === 'year' ? 'year' : 'month'} (incl. GST)
                          </span>
                        </p>
                      ) : null}
                    </div>

                    <Button
                      type="button"
                      variant={plan.id === 'plus' ? 'primary' : 'secondary'}
                      disabled={
                        !price ||
                        !props.razorpayConfigured ||
                        isComplimentaryActive ||
                        busyPriceId !== null
                      }
                      onClick={() => price && void handleStartCheckout(price.id)}
                    >
                      {busyPriceId === price?.id
                        ? 'Starting checkout…'
                        : isComplimentaryActive
                          ? isCurrent || props.effectivePlanId === 'pro'
                            ? 'Included in complimentary access'
                            : 'Managed by administrator'
                          : !props.razorpayConfigured
                            ? 'Configure Razorpay keys first'
                            : isCurrent
                              ? `Switch ${plan.name} interval`
                              : `Upgrade to ${plan.name}`}
                    </Button>
                  </div>
                );
              })}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-text-tertiary">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            Recurring charges follow RBI e-mandate pre-debit notification rules. View{' '}
            <Link href="/refund-policy" className="text-primary hover:underline">
              Refund &amp; Cancellation Policy
            </Link>
            .
          </p>
        </CardContent>
      </Card>

      {/* Payment History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary" aria-hidden="true" />
            Payment History ({props.payments.length})
          </CardTitle>
          <CardDescription>Verified billing records captured via payment webhooks.</CardDescription>
        </CardHeader>
        <CardContent>
          {props.payments.length === 0 ? (
            <p className="text-sm text-text-secondary">No payments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-text-tertiary">
                    <th className="py-2 pr-3">Date</th>
                    <th className="px-3 py-2">Amount</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Invoice / Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {props.payments.map((pay) => (
                    <tr key={pay.id}>
                      <td className="py-2.5 pr-3 tabular-nums text-text-secondary">
                        {(pay.paid_at ?? pay.created_at).slice(0, 10)}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-text-primary">
                        <MoneyText amount={pay.amount} currency={pay.currency} />
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant={
                            pay.status === 'captured'
                              ? 'success'
                              : pay.status === 'failed'
                                ? 'danger'
                                : 'warning'
                          }
                        >
                          {pay.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-text-secondary">
                        {pay.provider_invoice_id ?? pay.provider_payment_id}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel your subscription?"
        description={
          sub?.current_period_end
            ? `Your subscription will not renew. You will keep full ${PLAN_LABELS[sub.plan_id]} access until ${sub.current_period_end.slice(0, 10)}, after which your account returns to Free without deleting any data.`
            : 'This cancels your subscription and stops future renewals without deleting any of your workspace data.'
        }
        confirmLabel="Confirm cancellation"
        destructive
        isLoading={cancelling}
        onConfirm={handleCancelSubscription}
      />
    </div>
  );
}
