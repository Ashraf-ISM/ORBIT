'use client';

import * as React from 'react';
import Link from 'next/link';
import { Check, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { MoneyText } from '@/components/shared/money-text';
import {
  computeAnnualSavingsPct,
  computeGstBreakdown,
  FEATURE_COMPARISON_CATALOG,
} from '@/features/billing/domain/pricing';
import type { PublicPricingPlan } from '@/features/billing/server/queries';
import { cn } from '@/lib/utils/cn';

export function PricingTableClient({
  plans,
  internationalPlans,
  isAuthenticated,
}: {
  plans: PublicPricingPlan[];
  internationalPlans?: PublicPricingPlan[];
  isAuthenticated: boolean;
}) {
  const [interval, setInterval] = React.useState<'month' | 'year'>('month');
  const [currencyRegion, setCurrencyRegion] = React.useState<'INR' | 'USD'>('INR');
  const activePlans =
    currencyRegion === 'USD' && internationalPlans && internationalPlans.length > 0
      ? internationalPlans
      : plans;

  const plusPlan = activePlans.find((p) => p.id === 'plus');
  const maxSavingsPct =
    plusPlan?.monthlyPrice && plusPlan?.annualPrice
      ? computeAnnualSavingsPct(plusPlan.monthlyPrice.amount, plusPlan.annualPrice.amount)
      : 17;

  return (
    <div className="space-y-10">
      {/* Billing Interval & Currency Region Toggles */}
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <div
            role="group"
            aria-label="Billing interval"
            className="orbit-glass-pill inline-flex items-center rounded-[13px] p-1"
          >
            <button
              type="button"
              onClick={() => setInterval('month')}
              className={cn(
                'rounded-[9px] px-4 py-1.5 text-sm font-medium transition-all cursor-pointer',
                interval === 'month'
                  ? 'orbit-nav-active text-primary dark:text-white'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval('year')}
              className={cn(
                'inline-flex items-center gap-2 rounded-[9px] px-4 py-1.5 text-sm font-medium transition-all cursor-pointer',
                interval === 'year'
                  ? 'orbit-nav-active text-primary dark:text-white'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <span>Annual</span>
              {maxSavingsPct > 0 ? (
                <Badge variant="success">Save ~{maxSavingsPct}%</Badge>
              ) : null}
            </button>
          </div>

          {internationalPlans && internationalPlans.length > 0 ? (
            <div
              role="group"
              aria-label="Billing currency"
              className="orbit-glass-pill inline-flex items-center rounded-[13px] p-1"
            >
              <button
                type="button"
                onClick={() => setCurrencyRegion('INR')}
                className={cn(
                  'rounded-[9px] px-3 py-1.5 text-sm font-medium transition-all cursor-pointer',
                  currencyRegion === 'INR'
                    ? 'orbit-nav-active text-primary dark:text-white'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                INR ₹ (India)
              </button>
              <button
                type="button"
                onClick={() => setCurrencyRegion('USD')}
                className={cn(
                  'rounded-[9px] px-3 py-1.5 text-sm font-medium transition-all cursor-pointer',
                  currencyRegion === 'USD'
                    ? 'orbit-nav-active text-primary dark:text-white'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                USD $ (Global)
              </button>
            </div>
          ) : null}
        </div>
        <p className="text-xs text-text-secondary">
          {currencyRegion === 'INR'
            ? 'Initial INR pricing hypotheses via Razorpay (OQ-04: GST-inclusive display shown; final commercial pricing and GST invoicing subject to CA review prior to R2 public billing).'
            : 'International USD pricing hypotheses via Stripe (applicable local sales tax/VAT calculated at checkout).'}
        </p>
      </div>

      {/* Plan Cards */}
      <div className="grid gap-6 lg:grid-cols-3">
        {activePlans.map((plan) => {
          const price = interval === 'year' ? plan.annualPrice : plan.monthlyPrice;
          const isRecommended = plan.id === 'plus';
          const gst = price ? computeGstBreakdown(price.amount, price.tax_inclusive) : null;

          return (
            <Card
              key={plan.id}
              className={cn(
                'orbit-glass-hover flex flex-col justify-between',
                isRecommended && 'orbit-glass-kpi-violet border-primary/50 ring-1 ring-primary/30',
              )}
            >
              <div>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-lg">{plan.name}</CardTitle>
                    {isRecommended ? <Badge variant="primary">Popular</Badge> : null}
                  </div>
                  <CardDescription>{plan.description}</CardDescription>
                  <div className="pt-3">
                    {plan.id === 'free' || !price ? (
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-semibold tracking-tight tabular-nums text-text-primary">
                          ₹0
                        </span>
                        <span className="text-sm text-text-secondary">/ forever</span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-baseline gap-1">
                          <span className="text-3xl font-semibold tracking-tight tabular-nums text-text-primary">
                            <MoneyText amount={price.amount} currency={price.currency} />
                          </span>
                          <span className="text-sm text-text-secondary">
                            / {interval === 'year' ? 'year' : 'month'}
                          </span>
                        </div>
                        {gst ? (
                          <p className="text-[11px] text-text-tertiary">
                            {gst.taxInclusive
                              ? `Includes ${gst.gstRatePct}% GST (base ${price.currency} ${gst.baseAmount} + tax ${gst.gstAmount})`
                              : `+ ${gst.gstRatePct}% GST (total ${price.currency} ${gst.totalAmount})`}
                          </p>
                        ) : null}
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-2.5">
                  {FEATURE_COMPARISON_CATALOG.slice(0, 8).map((row) => {
                    const f = plan.features[row.featureKey];
                    const text = f ? row.formatter(f.enabled, f.limit, f.period) : '—';
                    if (text === '—') return null;
                    return (
                      <div key={row.featureKey} className="flex items-start gap-2 text-sm">
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-success"
                          aria-hidden="true"
                        />
                        <span className="text-text-secondary">
                          <strong className="font-medium text-text-primary">{text}</strong> —{' '}
                          {row.label}
                        </span>
                      </div>
                    );
                  })}
                </CardContent>
              </div>

              <div className="p-6 pt-2">
                <Link
                  href={isAuthenticated ? '/settings/billing' : '/signup'}
                  className={buttonVariants({
                    variant: isRecommended ? 'primary' : 'secondary',
                    className: 'w-full',
                  })}
                >
                  {isAuthenticated
                    ? plan.id === 'free'
                      ? 'Manage in Billing'
                      : `Choose ${plan.name} in Billing`
                    : plan.id === 'free'
                      ? 'Start free workspace'
                      : `Get started with ${plan.name}`}
                </Link>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Full Comparison Matrix */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Full feature &amp; quota comparison</CardTitle>
          <CardDescription>
            Core personal records (Finance ledger, Planner, Habits, Goals, Notes, Career, Private
            Journal, Full ZIP Data Export, and Account Deletion) are included on every plan and
            never deleted on downgrade.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-text-tertiary">
                <th className="py-2.5 pr-4">Capability</th>
                {plans.map((p) => (
                  <th key={p.id} className="px-3 py-2.5 font-semibold text-text-primary">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {FEATURE_COMPARISON_CATALOG.map((row) => (
                <tr key={row.featureKey}>
                  <td className="py-2.5 pr-4 text-text-primary">{row.label}</td>
                  {plans.map((p) => {
                    const f = p.features[row.featureKey];
                    const value = f ? row.formatter(f.enabled, f.limit, f.period) : '—';
                    return (
                      <td
                        key={`${p.id}-${row.featureKey}`}
                        className="px-3 py-2.5 text-text-secondary tabular-nums"
                      >
                        {value}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="orbit-glass flex items-start gap-2.5 rounded-[16px] p-4 text-xs text-text-secondary">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          Payments are processed securely via Razorpay Subscriptions (UPI Autopay &amp; cards,
          RBI e-mandate compliant). ORBIT never stores raw card numbers and updates entitlements
          strictly from cryptographically verified server webhooks. Cancel anytime before renewal;
          see our{' '}
          <Link href="/refund-policy" className="font-medium text-primary hover:underline">
            Refund &amp; Cancellation Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
