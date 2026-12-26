'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  CalendarClock,
  CreditCard,
  Landmark,
  PiggyBank,
  Plus,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MoneyText } from '@/components/shared/money-text';
import { EmptyState } from '@/components/shared/empty-state';
import { QuickTransactionDialog } from '@/features/finance/components/quick-transaction-dialog';
import { ACCOUNT_TYPE_LABELS } from '@/features/finance/components/finance-labels';
import { computeCreditCardDisplay } from '@/features/finance/domain/calculations';
import type { PeriodSummaryRow } from '@/features/finance/domain/calculations';
import type {
  AccountWithBalance,
  BudgetWithStatus,
  CategoryRow,
  LoanStatusItem,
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
}) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [dialogMode, setDialogMode] = React.useState<'expense' | 'income' | 'transfer'>('expense');

  const openEntry = (mode: 'expense' | 'income' | 'transfer') => {
    setDialogMode(mode);
    setDialogOpen(true);
  };

  const currencies = Object.keys(netWorthByCurrency).length > 0
    ? Object.keys(netWorthByCurrency)
    : [defaultCurrency];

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

  return (
    <div className="space-y-6">
      {/* Quick Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => openEntry('expense')}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Expense
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => openEntry('income')}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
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
            Import CSV
          </Link>
        </div>
        <Link
          href="/finance/analytics"
          className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-primary hover:underline"
        >
          <TrendingUp className="h-4 w-4" aria-hidden="true" />
          Open Finance Analytics →
        </Link>
      </div>

      {/* Per-Currency Net Worth & Liquid Position Strip (D-007: never sums mixed currencies) */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {currencies.map((curr) => {
          const nw = netWorthByCurrency[curr] ?? '0.0000';
          const liq = liquidByCurrency[curr] ?? '0.0000';
          const period = monthlySummary.find((m) => m.currency === curr);
          return (
            <React.Fragment key={curr}>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center justify-between">
                    <span>Net Worth ({curr})</span>
                    <Badge variant="default">{curr}</Badge>
                  </CardDescription>
                  <CardTitle className="text-[1.375rem]">
                    <MoneyText amount={nw} currency={curr} />
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-[0.75rem] text-text-secondary">
                  Liquid position:{' '}
                  <MoneyText amount={liq} currency={curr} className="text-text-primary" />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>This Month Income ({curr})</CardDescription>
                  <CardTitle className="text-[1.375rem]">
                    <MoneyText
                      amount={period?.income ?? '0.0000'}
                      currency={curr}
                      tone="income"
                    />
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-[0.75rem] text-text-secondary">
                  Transfers excluded from income
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>This Month Expense ({curr})</CardDescription>
                  <CardTitle className="text-[1.375rem]">
                    <MoneyText
                      amount={period?.expense ?? '0.0000'}
                      currency={curr}
                      tone="expense"
                    />
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-[0.75rem] text-text-secondary">
                  Excl. debt EMI:{' '}
                  <MoneyText
                    amount={period?.expenseExclDebt ?? '0.0000'}
                    currency={curr}
                    className="text-text-primary"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Net Cash Flow ({curr})</CardDescription>
                  <CardTitle className="text-[1.375rem]">
                    <MoneyText
                      amount={period?.netCashflow ?? '0.0000'}
                      currency={curr}
                      showPlusSign
                    />
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-[0.75rem] text-text-secondary">
                  Savings rate:{' '}
                  <span className="font-medium text-text-primary">
                    {period?.savingsRatePct !== null && period?.savingsRatePct !== undefined
                      ? `${period.savingsRatePct}%`
                      : 'N/A (no income)'}
                  </span>
                </CardContent>
              </Card>
            </React.Fragment>
          );
        })}
      </div>

      {/* Main Two-Column Overview */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Accounts Snapshot */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
                Active Accounts ({activeAccounts.length})
              </CardTitle>
              <Link
                href="/finance/accounts"
                className="text-[0.75rem] font-medium text-primary hover:underline"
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
              <ul className="divide-y divide-border/70">
                {activeAccounts.slice(0, 6).map((acc) => {
                  const isCard = acc.type === 'credit_card';
                  const cc = isCard ? computeCreditCardDisplay(acc.currentBalance) : null;
                  return (
                    <li key={acc.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <Link
                          href={`/finance/accounts/${acc.id}`}
                          className="flex items-center gap-1.5 truncate text-[0.875rem] font-medium text-text-primary hover:text-primary"
                        >
                          {isCard ? (
                            <CreditCard className="h-3.5 w-3.5 shrink-0 text-text-tertiary" aria-hidden="true" />
                          ) : null}
                          <span className="truncate">{acc.name}</span>
                        </Link>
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
                              className="text-[0.875rem] text-danger"
                            />
                            <p className="text-[0.6875rem] text-text-tertiary">Outstanding</p>
                          </>
                        ) : (
                          <MoneyText
                            amount={acc.currentBalance}
                            currency={acc.currency}
                            className="text-[0.875rem]"
                          />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Payments & EMIs (next 7 days) */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-warning" aria-hidden="true" />
                Upcoming Bills &amp; EMIs (7d)
              </CardTitle>
              <Link
                href="/finance/recurring"
                className="text-[0.75rem] font-medium text-primary hover:underline"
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
              <ul className="divide-y divide-border/70">
                {upcomingPayments.slice(0, 6).map((item) => (
                  <li key={`${item.kind}-${item.id}`} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link
                        href={item.href}
                        className="block truncate text-[0.875rem] font-medium text-text-primary hover:text-primary"
                      >
                        {item.title}
                      </Link>
                      <p className="text-[0.75rem] text-text-secondary">
                        Due {item.dueDate} · {item.subtitle}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {item.isOverdue ? <Badge variant="danger">Due</Badge> : null}
                      {item.amount ? (
                        <MoneyText amount={item.amount} currency={item.currency} />
                      ) : (
                        <Badge variant="default">EMI</Badge>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Recent Transactions */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Recent Transactions</CardTitle>
              <Link
                href="/finance/transactions"
                className="text-[0.75rem] font-medium text-primary hover:underline"
              >
                View all →
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentTransactions.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-border px-4 py-6 text-center">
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
              <ul className="divide-y divide-border/70">
                {recentTransactions.map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link
                        href={`/finance/transactions/${tx.id}`}
                        className="block truncate text-[0.875rem] font-medium text-text-primary hover:text-primary"
                      >
                        {tx.description || tx.categoryName}
                      </Link>
                      <p className="text-[0.75rem] text-text-secondary">
                        {tx.transactionDate} · {tx.accountName} · {tx.categoryName}
                      </p>
                    </div>
                    <MoneyText
                      amount={tx.type === 'income' ? tx.amount : `-${tx.amount}`}
                      currency={tx.currency}
                      tone={tx.type === 'income' ? 'income' : 'expense'}
                      showPlusSign={tx.type === 'income'}
                      className="shrink-0 text-[0.875rem]"
                    />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Budgets, Savings & Loans Digest */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <PiggyBank className="h-4 w-4 text-primary" aria-hidden="true" />
                Budgets, Savings &amp; Loans
              </CardTitle>
              <Link
                href="/finance/budgets"
                className="text-[0.75rem] font-medium text-primary hover:underline"
              >
                Budgets →
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeBudgets.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-text-tertiary">
                  Active Budgets
                </p>
                {activeBudgets.slice(0, 2).map((b) => (
                  <Link
                    key={b.id}
                    href={`/finance/budgets/${b.id}`}
                    className="block rounded-[10px] border border-border p-3 hover:border-border-strong"
                  >
                    <div className="flex items-center justify-between gap-2 text-[0.875rem]">
                      <span className="font-medium text-text-primary">{b.name}</span>
                      <span className="tabular-nums text-[0.8125rem] text-text-secondary">
                        <MoneyText amount={b.totalSpent} currency={b.currency} /> /{' '}
                        <MoneyText amount={b.totalLimit} currency={b.currency} />
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-sunken">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          b.overallUtilizationPct > 100
                            ? 'bg-danger'
                            : b.overallUtilizationPct >= b.warningThresholdPct
                              ? 'bg-warning'
                              : 'bg-primary',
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
                  <Link href="/finance/savings" className="text-[0.75rem] text-primary hover:underline">
                    All savings →
                  </Link>
                </div>
                {savingsGoals.slice(0, 2).map((g) => (
                  <Link
                    key={g.id}
                    href={`/finance/savings/${g.id}`}
                    className="block space-y-1 rounded-[10px] border border-border p-3 hover:border-border-strong"
                  >
                    <div className="flex items-center justify-between text-[0.875rem]">
                      <span className="font-medium text-text-primary">{g.name}</span>
                      <span className="font-semibold tabular-nums">{g.progressPct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                      <div className="h-full rounded-full bg-success" style={{ width: `${g.progressPct}%` }} />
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
                  <Link href="/finance/loans" className="text-[0.75rem] text-primary hover:underline">
                    All loans →
                  </Link>
                </div>
                {activeLoans.slice(0, 2).map((l) => (
                  <Link
                    key={l.id}
                    href={`/finance/loans/${l.id}`}
                    className="flex items-center justify-between rounded-[10px] border border-border p-3 hover:border-border-strong"
                  >
                    <div className="flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-text-tertiary" aria-hidden="true" />
                      <div>
                        <p className="text-[0.875rem] font-medium text-text-primary">{l.name}</p>
                        <p className="text-[0.75rem] text-text-secondary">{l.lender}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <MoneyText amount={l.outstandingAmount} currency={l.currency} className="text-[0.875rem]" />
                      <p className="text-[0.6875rem] text-text-tertiary">{l.progressPct}% repaid</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : null}

            {activeBudgets.length === 0 && savingsGoals.length === 0 && activeLoans.length === 0 ? (
              <div className="flex flex-wrap gap-2 py-2">
                <Link href="/finance/budgets" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                  Create budget
                </Link>
                <Link href="/finance/savings" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                  Add savings goal
                </Link>
                <Link href="/finance/loans" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                  Track a loan
                </Link>
              </div>
            ) : null}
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
