'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CreditCard,
  Landmark,
  PiggyBank,
  Plus,
  TrendingUp,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MoneyText } from '@/components/shared/money-text';
import { EmptyState } from '@/components/shared/empty-state';
import { QuickTransactionDialog } from '@/features/finance/components/quick-transaction-dialog';
import { ExpenseDonutGlass } from '@/features/finance/components/expense-donut-glass';
import { MonthlyTrendGlass } from '@/features/finance/components/monthly-trend-glass';
import { ACCOUNT_TYPE_LABELS } from '@/features/finance/components/finance-labels';
import { computeCreditCardDisplay } from '@/features/finance/domain/calculations';
import type { PeriodSummaryRow } from '@/features/finance/domain/calculations';
import type {
  AccountWithBalance,
  BudgetWithStatus,
  CategoryBreakdownItem,
  CategoryRow,
  LoanStatusItem,
  MonthlyCashflowTrendItem,
  SavingsGoalStatusItem,
  TransactionItem,
  UpcomingPaymentItem,
} from '@/features/finance/server/queries';
import type { DecimalString } from '@/lib/money';
import { cn } from '@/lib/utils/cn';

export function FinanceOverviewClient({
  todayLocal,
  defaultCurrency,
  accounts,
  activeAccounts,
  categories,
  liquidByCurrency,
  netWorthByCurrency,
  monthlySummary,
  activeBudgets,
  savingsGoals,
  activeLoans,
  upcomingPayments,
  recentTransactions,
  expenseBreakdown,
  monthlyTrend,
}: {
  todayLocal: string;
  defaultCurrency: string;
  accounts: AccountWithBalance[];
  activeAccounts: AccountWithBalance[];
  categories: CategoryRow[];
  liquidByCurrency: Record<string, DecimalString>;
  netWorthByCurrency: Record<string, DecimalString>;
  monthlySummary: PeriodSummaryRow[];
  activeBudgets: BudgetWithStatus[];
  savingsGoals: SavingsGoalStatusItem[];
  activeLoans: LoanStatusItem[];
  upcomingPayments: UpcomingPaymentItem[];
  recentTransactions: TransactionItem[];
  expenseBreakdown: CategoryBreakdownItem[];
  monthlyTrend: MonthlyCashflowTrendItem[];
}) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [dialogMode, setDialogMode] = React.useState<'expense' | 'income' | 'transfer'>('expense');

  const currencies = React.useMemo(() => {
    const keys = Object.keys(netWorthByCurrency);
    return keys.length > 0 ? keys : [defaultCurrency];
  }, [netWorthByCurrency, defaultCurrency]);

  const [selectedCurrency, setSelectedCurrency] = React.useState<string>(() =>
    currencies.includes(defaultCurrency) ? defaultCurrency : (currencies[0] ?? defaultCurrency),
  );

  const activeCurrency = currencies.includes(selectedCurrency)
    ? selectedCurrency
    : (currencies[0] ?? defaultCurrency);

  const openEntry = (mode: 'expense' | 'income' | 'transfer') => {
    setDialogMode(mode);
    setDialogOpen(true);
  };

  if (accounts.length === 0) {
    return (
      <EmptyState
        icon={<Wallet className="h-6 w-6" />}
        title="Set up your first finance account"
        description="Add a bank account, cash wallet, UPI savings account, or credit card to start tracking exact decimal balances, budgets, savings goals, and loans."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/finance/accounts" className={buttonVariants({ variant: 'primary' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create first account
            </Link>
            <Link href="/finance/categories" className={buttonVariants({ variant: 'secondary' })}>
              Review default categories
            </Link>
          </div>
        }
      />
    );
  }

  const nw = netWorthByCurrency[activeCurrency] ?? '0.0000';
  const liq = liquidByCurrency[activeCurrency] ?? '0.0000';
  const period = monthlySummary.find((m) => m.currency === activeCurrency);
  const savingsRatePct = period?.savingsRatePct ?? null;
  const clampedSavingsPct =
    savingsRatePct !== null ? Math.max(0, Math.min(100, savingsRatePct)) : 0;

  return (
    <div className="space-y-6">
      {/* Action Toolbar + Currency Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => openEntry('expense')}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Transaction
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => openEntry('income')}>
            <ArrowDownLeft className="h-3.5 w-3.5 text-success" aria-hidden="true" />
            Income
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={activeAccounts.length < 2}
            onClick={() => openEntry('transfer')}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            Transfer
          </Button>
          <Link
            href="/finance/import"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import (CSV)
          </Link>
          <Link
            href="/finance/people"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Family money
          </Link>
          <Link
            href="/finance/monthly"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            Monthly report
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currencies.length > 1 ? (
            <div
              role="group"
              aria-label="Active currency"
              className="orbit-glass-pill inline-flex items-center gap-1 rounded-full p-0.5"
            >
              {currencies.map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => setSelectedCurrency(curr)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer',
                    activeCurrency === curr
                      ? 'orbit-nav-active text-primary dark:text-white'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  {curr}
                </button>
              ))}
            </div>
          ) : null}
          <Link
            href="/finance/analytics"
            className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-primary hover:underline"
          >
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            Full Analytics →
          </Link>
        </div>
      </div>

      {/* 4 Tinted Glass Financial KPI Cards (Strict single-currency D-007 rule) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Income */}
        <div className="orbit-glass-kpi-emerald orbit-glass-hover rounded-[18px] p-5">
          <div className="flex items-start gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] border border-emerald-400/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
              aria-hidden="true"
            >
              <ArrowDownLeft className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.8125rem] font-medium text-text-secondary">
                Income ({activeCurrency})
              </p>
              <p className="mt-1 text-[1.5rem] font-bold leading-tight tabular-nums text-text-primary">
                <MoneyText
                  amount={period?.income ?? '0.0000'}
                  currency={activeCurrency}
                  tone="income"
                />
              </p>
              <p className="mt-1.5 text-[0.75rem] text-text-secondary">
                This month · transfers excluded
              </p>
            </div>
          </div>
        </div>

        {/* Expenses */}
        <div className="orbit-glass-kpi-rose orbit-glass-hover rounded-[18px] p-5">
          <div className="flex items-start gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] border border-rose-400/30 bg-rose-500/15 text-rose-600 dark:text-rose-300"
              aria-hidden="true"
            >
              <ArrowUpRight className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.8125rem] font-medium text-text-secondary">
                Expenses ({activeCurrency})
              </p>
              <p className="mt-1 text-[1.5rem] font-bold leading-tight tabular-nums text-text-primary">
                <MoneyText
                  amount={period?.expense ?? '0.0000'}
                  currency={activeCurrency}
                  tone="expense"
                />
              </p>
              <p className="mt-1.5 text-[0.75rem] text-text-secondary">
                Excl. EMI:{' '}
                <MoneyText
                  amount={period?.expenseExclDebt ?? '0.0000'}
                  currency={activeCurrency}
                  className="font-medium text-text-primary"
                />
              </p>
            </div>
          </div>
        </div>

        {/* Net Worth & Cash Flow */}
        <div className="orbit-glass-kpi-blue orbit-glass-hover rounded-[18px] p-5">
          <div className="flex items-start gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] border border-sky-400/30 bg-sky-500/15 text-sky-600 dark:text-sky-300"
              aria-hidden="true"
            >
              <Wallet className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.8125rem] font-medium text-text-secondary">
                Net Worth ({activeCurrency})
              </p>
              <p className="mt-1 text-[1.5rem] font-bold leading-tight tabular-nums text-text-primary">
                <MoneyText amount={nw} currency={activeCurrency} />
              </p>
              <p className="mt-1.5 text-[0.75rem] text-text-secondary">
                Liquid:{' '}
                <MoneyText
                  amount={liq}
                  currency={activeCurrency}
                  className="font-medium text-text-primary"
                />
              </p>
            </div>
          </div>
        </div>

        {/* Savings Rate */}
        <div className="orbit-glass-kpi-violet orbit-glass-hover rounded-[18px] p-5">
          <div className="flex items-start gap-3">
            <svg
              viewBox="0 0 44 44"
              className="h-11 w-11 shrink-0 -rotate-90"
              role="img"
              aria-label={
                savingsRatePct !== null
                  ? `Savings rate ${savingsRatePct} percent`
                  : 'Savings rate not yet available'
              }
            >
              <defs>
                <linearGradient id="finSavingsRing" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#a855f7" />
                </linearGradient>
              </defs>
              <circle
                cx="22"
                cy="22"
                r="17"
                fill="none"
                stroke="currentColor"
                strokeWidth="4.5"
                className="text-border/50"
              />
              <circle
                cx="22"
                cy="22"
                r="17"
                fill="none"
                stroke="url(#finSavingsRing)"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={`${(clampedSavingsPct / 100) * 106.8} 106.8`}
              />
            </svg>
            <div className="min-w-0 flex-1">
              <p className="text-[0.8125rem] font-medium text-text-secondary">Savings Rate</p>
              <p className="mt-1 text-[1.5rem] font-bold leading-tight tabular-nums text-text-primary">
                {savingsRatePct !== null ? `${savingsRatePct}%` : '—'}
              </p>
              <p className="mt-1.5 text-[0.75rem] text-text-secondary">
                Net:{' '}
                <MoneyText
                  amount={period?.netCashflow ?? '0.0000'}
                  currency={activeCurrency}
                  showPlusSign
                  className="font-medium text-text-primary"
                />
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Middle 2-Column Glass Visualizations (Expense Breakdown + Monthly Trend) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Expense Breakdown</CardTitle>
                <CardDescription>This month by category ({activeCurrency})</CardDescription>
              </div>
              <Badge variant="default">{activeCurrency}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <ExpenseDonutGlass items={expenseBreakdown} currency={activeCurrency} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Monthly Trend</CardTitle>
                <CardDescription>Last 6 months cash flow ({activeCurrency})</CardDescription>
              </div>
              <Link
                href="/finance/analytics"
                className="text-xs font-medium text-primary hover:underline"
              >
                Explore 12m →
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <MonthlyTrendGlass
              trend={monthlyTrend}
              currency={activeCurrency}
              todayLocal={todayLocal}
            />
          </CardContent>
        </Card>
      </div>

      {/* Bottom 2-Column Bento: Recent Transactions + Budgets */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Transactions */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Recent Transactions</CardTitle>
              <Link
                href="/finance/transactions"
                className="text-[0.8125rem] font-medium text-primary hover:underline"
              >
                View all →
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentTransactions.length === 0 ? (
              <div className="orbit-glass-subtle rounded-[14px] border-dashed px-4 py-7 text-center">
                <p className="text-[0.875rem] text-text-secondary">No transactions recorded yet.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="mt-3"
                  onClick={() => openEntry('expense')}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Record first transaction
                </Button>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {recentTransactions.slice(0, 6).map((tx) => (
                  <li key={tx.id}>
                    <Link
                      href={`/finance/transactions/${tx.id}`}
                      className="flex items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 transition-colors hover:bg-[var(--glass-bg-subtle)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border',
                            tx.type === 'income'
                              ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : 'border-indigo-400/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300',
                          )}
                          aria-hidden="true"
                        >
                          {tx.type === 'income' ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[0.875rem] font-medium text-text-primary">
                            {tx.description || tx.categoryName}
                          </p>
                          <p className="truncate text-[0.75rem] text-text-secondary">
                            {tx.categoryName} · {tx.accountName} · {tx.transactionDate}
                          </p>
                        </div>
                      </div>
                      <MoneyText
                        amount={tx.type === 'income' ? tx.amount : `-${tx.amount}`}
                        currency={tx.currency}
                        tone={tx.type === 'income' ? 'income' : 'expense'}
                        showPlusSign={tx.type === 'income'}
                        className={cn(
                          'shrink-0 text-[0.875rem] font-semibold',
                          tx.type === 'expense' && 'text-danger',
                        )}
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Budgets, Savings & Loans Digest */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <PiggyBank className="h-4 w-4 text-primary" aria-hidden="true" />
                Budgets &amp; Savings
              </CardTitle>
              <Link
                href="/finance/budgets"
                className="text-[0.8125rem] font-medium text-primary hover:underline"
              >
                Manage →
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeBudgets.length > 0 ? (
              <div className="space-y-2.5">
                {activeBudgets.slice(0, 3).map((b) => (
                  <Link
                    key={b.id}
                    href={`/finance/budgets/${b.id}`}
                    className="orbit-glass-subtle block rounded-[13px] p-3.5 hover:border-[var(--glass-border-hover)]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[0.875rem]">
                      <span className="font-semibold text-text-primary">{b.name}</span>
                      <span className="tabular-nums text-[0.8125rem] text-text-secondary">
                        <MoneyText amount={b.totalSpent} currency={b.currency} /> /{' '}
                        <MoneyText amount={b.totalLimit} currency={b.currency} />{' '}
                        <strong className="ml-1 text-text-primary">{b.overallUtilizationPct}%</strong>
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-border/40">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          b.overallUtilizationPct > 100
                            ? 'bg-gradient-to-r from-rose-500 to-red-500'
                            : b.overallUtilizationPct >= b.warningThresholdPct
                              ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                              : 'bg-gradient-to-r from-emerald-400 via-sky-500 to-indigo-500',
                        )}
                        style={{ width: `${Math.min(b.overallUtilizationPct, 100)}%` }}
                      />
                    </div>
                  </Link>
                ))}
              </div>
            ) : null}

            {savingsGoals.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-text-tertiary">
                    Savings Goals
                  </p>
                  <Link
                    href="/finance/savings"
                    className="text-[0.75rem] font-medium text-primary hover:underline"
                  >
                    All savings →
                  </Link>
                </div>
                {savingsGoals.slice(0, 2).map((g) => (
                  <Link
                    key={g.id}
                    href={`/finance/savings/${g.id}`}
                    className="orbit-glass-subtle block space-y-1.5 rounded-[13px] p-3 hover:border-[var(--glass-border-hover)]"
                  >
                    <div className="flex items-center justify-between text-[0.875rem]">
                      <span className="font-medium text-text-primary">{g.name}</span>
                      <span className="font-semibold tabular-nums text-text-primary">
                        {g.progressPct}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-border/40">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500"
                        style={{ width: `${Math.min(g.progressPct, 100)}%` }}
                      />
                    </div>
                  </Link>
                ))}
              </div>
            ) : null}

            {activeLoans.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-text-tertiary">
                    Active Loans
                  </p>
                  <Link
                    href="/finance/loans"
                    className="text-[0.75rem] font-medium text-primary hover:underline"
                  >
                    All loans →
                  </Link>
                </div>
                {activeLoans.slice(0, 2).map((l) => (
                  <Link
                    key={l.id}
                    href={`/finance/loans/${l.id}`}
                    className="orbit-glass-subtle flex items-center justify-between rounded-[13px] p-3 hover:border-[var(--glass-border-hover)]"
                  >
                    <div className="flex items-center gap-2.5">
                      <Landmark className="h-4 w-4 text-text-tertiary" aria-hidden="true" />
                      <div>
                        <p className="text-[0.875rem] font-medium text-text-primary">{l.name}</p>
                        <p className="text-[0.75rem] text-text-secondary">{l.lender}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <MoneyText
                        amount={l.outstandingAmount}
                        currency={l.currency}
                        className="text-[0.875rem] font-semibold"
                      />
                      <p className="text-[0.6875rem] text-text-tertiary">{l.progressPct}% repaid</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : null}

            {activeBudgets.length === 0 && savingsGoals.length === 0 && activeLoans.length === 0 ? (
              <div className="orbit-glass-subtle flex flex-wrap justify-center gap-2 rounded-[14px] border-dashed px-4 py-6">
                <Link
                  href="/finance/budgets"
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  Create budget
                </Link>
                <Link
                  href="/finance/savings"
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  Add savings goal
                </Link>
                <Link
                  href="/finance/loans"
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  Track a loan
                </Link>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Accounts & Upcoming Bills (Preserving Full Overview Capabilities) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
                Active Accounts ({activeAccounts.length})
              </CardTitle>
              <Link
                href="/finance/accounts"
                className="text-[0.8125rem] font-medium text-primary hover:underline"
              >
                Manage accounts →
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {activeAccounts.length === 0 ? (
              <p className="text-[0.875rem] text-text-secondary">
                All accounts are currently archived.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {activeAccounts.slice(0, 6).map((acc) => {
                  const isCard = acc.type === 'credit_card';
                  const cc = isCard ? computeCreditCardDisplay(acc.currentBalance) : null;
                  return (
                    <li key={acc.id}>
                      <Link
                        href={`/finance/accounts/${acc.id}`}
                        className="flex items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 transition-colors hover:bg-[var(--glass-bg-subtle)]"
                      >
                        <div className="min-w-0">
                          <span className="flex items-center gap-1.5 truncate text-[0.875rem] font-medium text-text-primary">
                            {isCard ? (
                              <CreditCard
                                className="h-3.5 w-3.5 shrink-0 text-text-tertiary"
                                aria-hidden="true"
                              />
                            ) : null}
                            <span className="truncate">{acc.name}</span>
                          </span>
                          <p className="text-[0.75rem] text-text-secondary">
                            {ACCOUNT_TYPE_LABELS[acc.type]}
                            {acc.institution ? ` · ${acc.institution}` : ''}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          {isCard && cc && Number(cc.outstanding) > 0 ? (
                            <>
                              <MoneyText
                                amount={cc.outstanding}
                                currency={acc.currency}
                                className="text-[0.875rem] font-semibold text-danger"
                              />
                              <p className="text-[0.6875rem] text-text-tertiary">Outstanding</p>
                            </>
                          ) : (
                            <MoneyText
                              amount={acc.currentBalance}
                              currency={acc.currency}
                              className="text-[0.875rem] font-semibold"
                            />
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-warning" aria-hidden="true" />
                Upcoming Bills &amp; EMIs (7d)
              </CardTitle>
              <Link
                href="/finance/recurring"
                className="text-[0.8125rem] font-medium text-primary hover:underline"
              >
                Recurring rules →
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {upcomingPayments.length === 0 ? (
              <p className="py-4 text-[0.875rem] text-text-secondary">
                No recurring bills or loan EMIs due in the next 7 days.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {upcomingPayments.slice(0, 6).map((item) => (
                  <li key={`${item.kind}-${item.id}`}>
                    <Link
                      href={item.href}
                      className="flex items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 transition-colors hover:bg-[var(--glass-bg-subtle)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[0.875rem] font-medium text-text-primary">
                          {item.title}
                        </p>
                        <p className="text-[0.75rem] text-text-secondary">
                          Due {item.dueDate} · {item.subtitle}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.isOverdue ? <Badge variant="danger">Due</Badge> : null}
                        {item.amount ? (
                          <MoneyText
                            amount={item.amount}
                            currency={item.currency}
                            className="font-semibold"
                          />
                        ) : (
                          <Badge variant="default">EMI</Badge>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <QuickTransactionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        accounts={accounts}
        categories={categories}
        todayLocal={todayLocal}
        defaultMode={dialogMode}
      />
    </div>
  );
}
