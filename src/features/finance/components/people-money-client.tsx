'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  HandCoins,
  Home,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MoneyText } from '@/components/shared/money-text';
import { EmptyState } from '@/components/shared/empty-state';
import { FieldError } from '@/components/shared/field-error';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_LIST,
  PEOPLE_KIND_META,
  PEOPLE_MONEY_KINDS,
  PEOPLE_MONEY_PURPOSES,
  PEOPLE_PURPOSE_LABELS,
  PERSON_RELATIONSHIP_LABELS,
  PERSON_RELATIONSHIPS,
} from '@/features/finance/components/finance-labels';
import type {
  PeopleMonthSummary,
  PeopleOverallTotals,
  PersonCurrencyBalance,
} from '@/features/finance/domain/people';
import type { MonthRange } from '@/features/finance/domain/monthly-report';
import {
  createPeopleMoneyEntryAction,
  createPersonAction,
  deletePeopleMoneyEntryAction,
  deletePersonAction,
} from '@/features/finance/server/people-actions';
import type { PeopleMoneyEntryItem, PersonItem } from '@/features/finance/server/people-queries';
import type { AccountWithBalance, CategoryRow } from '@/features/finance/server/queries';
import type {
  PaymentMethod,
  PeopleMoneyKind,
  PeopleMoneyPurpose,
  PersonRelationship,
} from '@/types/database';
import { cn } from '@/lib/utils/cn';

type FieldErrors = Record<string, string[]>;

function errAttrs(errors: FieldErrors, field: string, prefix: string) {
  return errors[field]
    ? { 'aria-invalid': true as const, 'aria-describedby': `${prefix}-err-${field}` }
    : {};
}

export function PeopleMoneyClient({
  people,
  personBalances,
  overall,
  monthSummary,
  history,
  entriesTruncated,
  accounts,
  categories,
  currency,
  todayLocal,
  monthRange,
  prevMonth,
  nextMonth,
  selectedPersonId,
}: {
  people: PersonItem[];
  personBalances: Record<string, PersonCurrencyBalance | null>;
  overall: PeopleOverallTotals;
  monthSummary: PeopleMonthSummary;
  history: PeopleMoneyEntryItem[];
  entriesTruncated: boolean;
  accounts: AccountWithBalance[];
  categories: CategoryRow[];
  currency: string;
  todayLocal: string;
  monthRange: MonthRange;
  prevMonth: string;
  nextMonth: string;
  selectedPersonId: string | null;
}) {
  const router = useRouter();
  const month = monthRange.month;
  const activePeople = people.filter((p) => !p.isArchived);
  const selectedPerson = people.find((p) => p.id === selectedPersonId) ?? null;

  const personName = React.useCallback(
    (id: string) => people.find((p) => p.id === id)?.name ?? 'Person',
    [people],
  );

  // ----- Add person form -----
  const [showPersonForm, setShowPersonForm] = React.useState(people.length === 0);
  const [pName, setPName] = React.useState('');
  const [pRelationship, setPRelationship] = React.useState<PersonRelationship>('family');
  const [pLabel, setPLabel] = React.useState('');
  const [personErrors, setPersonErrors] = React.useState<FieldErrors>({});
  const [savingPerson, setSavingPerson] = React.useState(false);

  const handleCreatePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPerson(true);
    setPersonErrors({});
    const res = await createPersonAction({
      name: pName,
      relationship: pRelationship,
      relationLabel: pLabel,
      notes: '',
    });
    setSavingPerson(false);
    if (!res.ok) {
      setPersonErrors(res.error.fieldErrors ?? {});
      toast.error(res.error.message);
      return;
    }
    toast.success(`Added "${res.data.name}".`);
    setPName('');
    setPLabel('');
    setShowPersonForm(false);
    setEntryPersonId(res.data.id);
    setShowEntryForm(true);
    router.refresh();
  };

  // ----- Add entry form -----
  const [showEntryForm, setShowEntryForm] = React.useState(false);
  const [entryPersonId, setEntryPersonId] = React.useState<string>(
    selectedPersonId ?? activePeople[0]?.id ?? '',
  );
  const [kind, setKind] = React.useState<PeopleMoneyKind>('given');
  const [amount, setAmount] = React.useState('');
  const [entryDate, setEntryDate] = React.useState(todayLocal);
  const [purpose, setPurpose] = React.useState<PeopleMoneyPurpose>('household');
  const [description, setDescription] = React.useState('');
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod | ''>('upi');
  const [dueDate, setDueDate] = React.useState('');
  const [recordInLedger, setRecordInLedger] = React.useState(true);
  const [accountId, setAccountId] = React.useState<string>(accounts[0]?.id ?? '');
  const [categoryId, setCategoryId] = React.useState<string>('');
  const [entryErrors, setEntryErrors] = React.useState<FieldErrors>({});
  const [savingEntry, setSavingEntry] = React.useState(false);

  const kindMeta = PEOPLE_KIND_META[kind];
  const ledgerEligible = kindMeta.ledgerPostable;
  const postToLedger = ledgerEligible && recordInLedger && accounts.length > 0;
  const selectedAccount = accounts.find((a) => a.id === accountId) ?? null;
  const entryCurrency = postToLedger && selectedAccount ? selectedAccount.currency : currency;
  const ledgerCategoryKind = kind === 'received' ? 'income' : 'expense';
  const ledgerCategories = categories.filter((c) => c.kind === ledgerCategoryKind);

  // Suggest the seeded Family category whenever the ledger kind changes.
  const suggestedCategoryId = React.useMemo(() => {
    const target = kind === 'received' ? 'family support' : 'family & home';
    return ledgerCategories.find((c) => c.name.toLowerCase() === target)?.id ?? '';
  }, [kind, ledgerCategories]);
  const effectiveCategoryId =
    categoryId && ledgerCategories.some((c) => c.id === categoryId) ? categoryId : suggestedCategoryId;

  const openEntryFor = (personId: string, presetKind?: PeopleMoneyKind) => {
    setEntryPersonId(personId);
    if (presetKind) setKind(presetKind);
    setEntryErrors({});
    setShowEntryForm(true);
    requestAnimationFrame(() => {
      document.getElementById('people-entry-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEntry(true);
    setEntryErrors({});
    const res = await createPeopleMoneyEntryAction({
      personId: entryPersonId,
      kind,
      amount: amount.trim().replace(/,/g, ''),
      currency: entryCurrency,
      entryDate,
      purpose,
      description,
      paymentMethod: paymentMethod || null,
      dueDate: kind === 'lent' || kind === 'borrowed' ? dueDate || null : null,
      recordInLedger: postToLedger,
      accountId: postToLedger ? accountId || null : null,
      categoryId: postToLedger ? effectiveCategoryId || null : null,
    });
    setSavingEntry(false);
    if (!res.ok) {
      setEntryErrors(res.error.fieldErrors ?? {});
      toast.error(res.error.message);
      return;
    }
    toast.success(
      res.data.postedToLedger
        ? `Saved and recorded as ${kind === 'received' ? 'income' : 'expense'} in your account.`
        : 'Entry saved.',
    );
    setAmount('');
    setDescription('');
    setDueDate('');
    router.refresh();
  };

  // ----- Deletes -----
  const [deleteEntryTarget, setDeleteEntryTarget] = React.useState<PeopleMoneyEntryItem | null>(null);
  const [deletePersonTarget, setDeletePersonTarget] = React.useState<PersonItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const handleDeleteEntry = async () => {
    if (!deleteEntryTarget) return;
    setDeleting(true);
    const res = await deletePeopleMoneyEntryAction({
      id: deleteEntryTarget.id,
      alsoDeleteLedgerTransaction: true,
    });
    setDeleting(false);
    setDeleteEntryTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(res.data.ledgerDeleted ? 'Entry and its ledger transaction deleted.' : 'Entry deleted.');
    router.refresh();
  };

  const handleDeletePerson = async () => {
    if (!deletePersonTarget) return;
    setDeleting(true);
    const res = await deletePersonAction({ id: deletePersonTarget.id });
    setDeleting(false);
    const name = deletePersonTarget.name;
    setDeletePersonTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Removed "${name}".`);
    router.push('/finance/people');
    router.refresh();
  };

  const buildHref = (next: { month?: string; person?: string | null }) => {
    const params = new URLSearchParams();
    params.set('month', next.month ?? month);
    const p = next.person === undefined ? selectedPersonId : next.person;
    if (p) params.set('person', p);
    return `/finance/people?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      {/* Intro + actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-xl">
          <h2 className="flex items-center gap-2 text-[1.125rem] font-semibold text-text-primary">
            <Users className="h-5 w-5 text-primary" aria-hidden="true" />
            People &amp; Family Money
          </h2>
          <p className="text-[0.875rem] text-text-secondary">
            Track money you send home, give to family, lend to friends, or borrow — with purpose,
            date, and who still owes whom.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setShowPersonForm((v) => !v)}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Add person
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={activePeople.length === 0}
            onClick={() => openEntryFor(entryPersonId || activePeople[0]?.id || '')}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Record money
          </Button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="orbit-glass-kpi-violet rounded-[18px] p-5">
          <p className="text-[0.8125rem] font-medium text-text-secondary">
            Given this month ({monthRange.shortLabel})
          </p>
          <p className="mt-1 text-[1.5rem] font-bold tabular-nums text-text-primary">
            <MoneyText amount={monthSummary.givenTotal} currency={currency} />
          </p>
          <p className="mt-1 text-[0.75rem] text-text-secondary">
            {monthSummary.entryCount} entries · total out{' '}
            <MoneyText amount={monthSummary.totalOut} currency={currency} />
          </p>
        </div>
        <div className="orbit-glass-kpi-emerald rounded-[18px] p-5">
          <p className="text-[0.8125rem] font-medium text-text-secondary">Others owe you</p>
          <p className="mt-1 text-[1.5rem] font-bold tabular-nums text-success">
            <MoneyText amount={overall.totalTheyOweYou} currency={currency} />
          </p>
          <p className="mt-1 text-[0.75rem] text-text-secondary">Outstanding money you lent</p>
        </div>
        <div className="orbit-glass-kpi-rose rounded-[18px] p-5">
          <p className="text-[0.8125rem] font-medium text-text-secondary">You owe others</p>
          <p className="mt-1 text-[1.5rem] font-bold tabular-nums text-danger">
            <MoneyText amount={overall.totalYouOweThem} currency={currency} />
          </p>
          <p className="mt-1 text-[0.75rem] text-text-secondary">Outstanding money you borrowed</p>
        </div>
        <div className="orbit-glass-kpi-blue rounded-[18px] p-5">
          <p className="text-[0.8125rem] font-medium text-text-secondary">Lifetime family support</p>
          <p className="mt-1 text-[1.5rem] font-bold tabular-nums text-text-primary">
            <MoneyText amount={overall.totalGiven} currency={currency} />
          </p>
          <p className="mt-1 text-[0.75rem] text-text-secondary">
            Received <MoneyText amount={overall.totalReceived} currency={currency} />
          </p>
        </div>
      </div>

      {/* Add person */}
      {showPersonForm ? (
        <Card className="border-primary/35">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
                Add a person
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close add person form"
                onClick={() => setShowPersonForm(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <CardDescription>
              e.g. &ldquo;Home&rdquo; (Parents), &ldquo;Rahul&rdquo; (Brother), &ldquo;Amit&rdquo; (Friend).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreatePerson(e)} className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="person-name" requiredIndicator>
                  Name
                </Label>
                <Input
                  id="person-name"
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="e.g. Home, Rahul"
                  required
                  {...errAttrs(personErrors, 'name', 'person')}
                />
                <FieldError id="person-err-name" messages={personErrors.name} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="person-rel">Relationship</Label>
                <Select
                  id="person-rel"
                  value={pRelationship}
                  onChange={(e) => setPRelationship(e.target.value as PersonRelationship)}
                >
                  {PERSON_RELATIONSHIPS.map((r) => (
                    <option key={r} value={r}>
                      {PERSON_RELATIONSHIP_LABELS[r]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="person-label">Label (optional)</Label>
                <Input
                  id="person-label"
                  value={pLabel}
                  onChange={(e) => setPLabel(e.target.value)}
                  placeholder="e.g. Brother, Mother, Parents"
                  {...errAttrs(personErrors, 'relationLabel', 'person')}
                />
                <FieldError id="person-err-relationLabel" messages={personErrors.relationLabel} />
              </div>
              <div className="flex justify-end gap-2 sm:col-span-3">
                <Button type="button" variant="secondary" onClick={() => setShowPersonForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={savingPerson} loadingLabel="Adding…">
                  Add person
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Record money entry */}
      {showEntryForm && activePeople.length > 0 ? (
        <Card id="people-entry-form" className="scroll-mt-24 border-primary/35">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <HandCoins className="h-4 w-4 text-primary" aria-hidden="true" />
                Record money
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close record money form"
                onClick={() => setShowEntryForm(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreateEntry(e)} className="space-y-5">
              {/* Kind segmented control */}
              <fieldset>
                <legend className="mb-2 text-[0.8125rem] font-medium text-text-primary">
                  What happened?
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {PEOPLE_MONEY_KINDS.map((k) => {
                    const meta = PEOPLE_KIND_META[k];
                    const active = kind === k;
                    return (
                      <label
                        key={k}
                        className={cn(
                          'orbit-glass-subtle flex cursor-pointer items-center gap-2 rounded-[12px] px-3 py-2.5 text-[0.875rem] font-medium transition-all',
                          active
                            ? 'orbit-nav-active text-primary dark:text-white'
                            : 'text-text-secondary hover:text-text-primary',
                        )}
                      >
                        <input
                          type="radio"
                          name="people-kind"
                          value={k}
                          checked={active}
                          onChange={() => setKind(k)}
                          className="sr-only"
                        />
                        {meta.flow === 'out' ? (
                          <ArrowUpRight className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
                        ) : (
                          <ArrowDownLeft className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                        )}
                        <span>{meta.label}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-2 text-[0.8125rem] text-text-secondary">{kindMeta.description}</p>
              </fieldset>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="entry-person" requiredIndicator>
                    Person
                  </Label>
                  <Select
                    id="entry-person"
                    value={entryPersonId}
                    onChange={(e) => setEntryPersonId(e.target.value)}
                    {...errAttrs(entryErrors, 'personId', 'entry')}
                  >
                    {activePeople.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.relationLabel ? ` (${p.relationLabel})` : ''}
                      </option>
                    ))}
                  </Select>
                  <FieldError id="entry-err-personId" messages={entryErrors.personId} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="entry-amount" requiredIndicator>
                    Amount ({entryCurrency})
                  </Label>
                  <Input
                    id="entry-amount"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 5000"
                    required
                    {...errAttrs(entryErrors, 'amount', 'entry')}
                  />
                  <FieldError id="entry-err-amount" messages={entryErrors.amount} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="entry-date" requiredIndicator>
                    Date
                  </Label>
                  <Input
                    id="entry-date"
                    type="date"
                    value={entryDate}
                    max={todayLocal}
                    onChange={(e) => setEntryDate(e.target.value)}
                    required
                    {...errAttrs(entryErrors, 'entryDate', 'entry')}
                  />
                  <FieldError id="entry-err-entryDate" messages={entryErrors.entryDate} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="entry-purpose">Purpose</Label>
                  <Select
                    id="entry-purpose"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value as PeopleMoneyPurpose)}
                  >
                    {PEOPLE_MONEY_PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {PEOPLE_PURPOSE_LABELS[p]}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="entry-method">Paid via</Label>
                  <Select
                    id="entry-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | '')}
                  >
                    <option value="">Not specified</option>
                    {PAYMENT_METHOD_LIST.map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </Select>
                </div>

                {kind === 'lent' || kind === 'borrowed' ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="entry-due">Expected return date (optional)</Label>
                    <Input
                      id="entry-due"
                      type="date"
                      value={dueDate}
                      min={entryDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      {...errAttrs(entryErrors, 'dueDate', 'entry')}
                    />
                    <FieldError id="entry-err-dueDate" messages={entryErrors.dueDate} />
                  </div>
                ) : null}

                <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                  <Label htmlFor="entry-desc">Note / details (optional)</Label>
                  <Input
                    id="entry-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Monthly ration, Rahul's exam fees, Diwali gift"
                    {...errAttrs(entryErrors, 'description', 'entry')}
                  />
                  <FieldError id="entry-err-description" messages={entryErrors.description} />
                </div>
              </div>

              {/* Ledger posting */}
              {ledgerEligible ? (
                <div className="orbit-glass-subtle space-y-3 rounded-[14px] p-4">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={recordInLedger}
                      onChange={(e) => setRecordInLedger(e.target.checked)}
                      disabled={accounts.length === 0}
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                    <span>
                      <span className="block text-[0.875rem] font-semibold text-text-primary">
                        Also record as {kind === 'received' ? 'income' : 'expense'} in my account
                      </span>
                      <span className="text-[0.8125rem] text-text-secondary">
                        Updates your account balance and monthly spending report automatically.
                      </span>
                    </span>
                  </label>
                  {accounts.length === 0 ? (
                    <p className="text-[0.8125rem] text-text-secondary">
                      <Link href="/finance/accounts" className="font-medium text-primary hover:underline">
                        Create an account
                      </Link>{' '}
                      first to link entries to your ledger.
                    </p>
                  ) : recordInLedger ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="entry-account" requiredIndicator>
                          Account
                        </Label>
                        <Select
                          id="entry-account"
                          value={accountId}
                          onChange={(e) => setAccountId(e.target.value)}
                          {...errAttrs(entryErrors, 'accountId', 'entry')}
                        >
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.currency})
                            </option>
                          ))}
                        </Select>
                        <FieldError id="entry-err-accountId" messages={entryErrors.accountId} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="entry-category">Category</Label>
                        <Select
                          id="entry-category"
                          value={effectiveCategoryId}
                          onChange={(e) => setCategoryId(e.target.value)}
                          {...errAttrs(entryErrors, 'categoryId', 'entry')}
                        >
                          <option value="">Uncategorized</option>
                          {ledgerCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </Select>
                        <FieldError id="entry-err-categoryId" messages={entryErrors.categoryId} />
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="orbit-glass-subtle rounded-[14px] p-4 text-[0.8125rem] text-text-secondary">
                  Loans and repayments are tracked here as balances (who owes whom). They are{' '}
                  <strong className="text-text-primary">not counted as income or expense</strong>, so
                  your spending reports stay accurate.
                </p>
              )}

              {entryErrors.recordInLedger ? (
                <FieldError id="entry-err-recordInLedger" messages={entryErrors.recordInLedger} />
              ) : null}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setShowEntryForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={savingEntry} loadingLabel="Saving…">
                  Save entry
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {people.length === 0 ? (
        <EmptyState
          icon={<Home className="h-6 w-6" />}
          title="Start tracking family & personal money"
          description="Add the people you exchange money with — Home, Brother, Mother, friends — then record every amount with its purpose and date."
          action={
            <Button type="button" onClick={() => setShowPersonForm(true)}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add first person
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* People list with balances */}
          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h3 className="text-[0.9375rem] font-semibold text-text-primary">People</h3>
              {selectedPerson ? (
                <Link
                  href={buildHref({ person: null })}
                  className="text-[0.8125rem] font-medium text-primary hover:underline"
                >
                  Show everyone
                </Link>
              ) : null}
            </div>
            <ul className="space-y-2.5">
              {people.map((p) => {
                const b = personBalances[p.id];
                const active = p.id === selectedPersonId;
                const theyOwe = b && Number(b.theyOweYou) > 0;
                const youOwe = b && Number(b.youOweThem) > 0;
                return (
                  <li key={p.id}>
                    <div
                      className={cn(
                        'orbit-glass rounded-[16px] p-4 transition-all',
                        active && 'orbit-nav-active',
                        p.isArchived && 'opacity-70',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <Link href={buildHref({ person: p.id })} className="min-w-0 flex-1">
                          <p className="truncate text-[0.9375rem] font-semibold text-text-primary">
                            {p.name}
                          </p>
                          <p className="text-[0.75rem] text-text-secondary">
                            {p.relationLabel || PERSON_RELATIONSHIP_LABELS[p.relationship]}
                            {b?.lastEntryDate ? ` · last ${b.lastEntryDate}` : ''}
                          </p>
                        </Link>
                        <div className="text-right">
                          {theyOwe ? (
                            <>
                              <MoneyText
                                amount={b.theyOweYou}
                                currency={currency}
                                className="text-[0.9375rem] font-bold text-success"
                              />
                              <p className="text-[0.6875rem] text-text-tertiary">owes you</p>
                            </>
                          ) : youOwe ? (
                            <>
                              <MoneyText
                                amount={b.youOweThem}
                                currency={currency}
                                className="text-[0.9375rem] font-bold text-danger"
                              />
                              <p className="text-[0.6875rem] text-text-tertiary">you owe</p>
                            </>
                          ) : (
                            <>
                              <MoneyText
                                amount={b?.given ?? '0'}
                                currency={currency}
                                className="text-[0.9375rem] font-bold text-text-primary"
                              />
                              <p className="text-[0.6875rem] text-text-tertiary">given (lifetime)</p>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {b && b.overdueLoanCount > 0 ? (
                            <Badge variant="danger">
                              <CalendarClock className="h-3 w-3" aria-hidden="true" />
                              {b.overdueLoanCount} overdue
                            </Badge>
                          ) : null}
                          {p.isArchived ? <Badge variant="warning">Archived</Badge> : null}
                          <Badge variant="default">{b?.entryCount ?? 0} entries</Badge>
                        </div>
                        <div className="flex items-center gap-1">
                          {!p.isArchived ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openEntryFor(p.id)}
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Add
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${p.name}`}
                            onClick={() => setDeletePersonTarget(p)}
                            className="h-8 w-8 min-h-8 min-w-8 text-text-secondary hover:text-danger"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Month summary + history */}
          <div className="space-y-5 lg:col-span-7">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {selectedPerson ? `${selectedPerson.name} · ` : ''}
                    {monthRange.label}
                  </CardTitle>
                  <div className="orbit-glass-pill inline-flex items-center gap-1 rounded-full p-0.5">
                    <Link
                      href={buildHref({ month: prevMonth })}
                      aria-label="Previous month"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-text-secondary hover:text-text-primary"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <span className="px-1 text-xs font-semibold tabular-nums text-text-primary">
                      {monthRange.shortLabel}
                    </span>
                    <Link
                      href={buildHref({ month: nextMonth })}
                      aria-label="Next month"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-text-secondary hover:text-text-primary"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
                <CardDescription>
                  Money out by purpose this month ({currency}).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {monthSummary.outByPurpose.length === 0 ? (
                  <p className="text-[0.875rem] text-text-secondary">
                    No money given or lent in {monthRange.label}.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {monthSummary.outByPurpose.map((row) => (
                      <li key={row.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[0.875rem]">
                          <span className="font-medium text-text-primary">
                            {PEOPLE_PURPOSE_LABELS[row.key]}
                          </span>
                          <span className="tabular-nums text-text-secondary">
                            <MoneyText amount={row.amount} currency={currency} />{' '}
                            <span className="text-text-tertiary">· {row.pct}%</span>
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-border/40">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-400 via-indigo-500 to-violet-500"
                            style={{ width: `${Math.max(row.pct, 2)}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {monthSummary.outByPerson.length > 1 && !selectedPerson ? (
                  <div className="flex flex-wrap gap-2 border-t border-[var(--glass-border)] pt-3">
                    {monthSummary.outByPerson.map((row) => (
                      <Badge key={row.key} variant="primary">
                        {personName(row.key)} · <MoneyText amount={row.amount} currency={currency} />
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">History ({history.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {history.length === 0 ? (
                  <p className="text-[0.875rem] text-text-secondary">
                    No entries {selectedPerson ? `for ${selectedPerson.name} ` : ''}in {monthRange.label}.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {history.map((e) => {
                      const meta = PEOPLE_KIND_META[e.kind];
                      return (
                        <li
                          key={e.id}
                          className="flex items-start justify-between gap-3 rounded-[12px] px-3 py-2.5 transition-colors hover:bg-[var(--glass-bg-subtle)]"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <span
                              className={cn(
                                'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border',
                                meta.flow === 'out'
                                  ? 'border-rose-400/30 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                                  : 'border-emerald-400/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
                              )}
                              aria-hidden="true"
                            >
                              {meta.flow === 'out' ? (
                                <ArrowUpRight className="h-4 w-4" />
                              ) : (
                                <ArrowDownLeft className="h-4 w-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[0.875rem] font-medium text-text-primary">
                                {meta.shortLabel} · {e.personName}
                              </p>
                              <p className="text-[0.75rem] text-text-secondary">
                                {e.entryDate} · {PEOPLE_PURPOSE_LABELS[e.purpose]}
                                {e.paymentMethod ? ` · ${PAYMENT_METHOD_LABELS[e.paymentMethod]}` : ''}
                                {e.dueDate ? ` · due ${e.dueDate}` : ''}
                              </p>
                              {e.description ? (
                                <p className="mt-0.5 text-[0.8125rem] text-text-secondary">{e.description}</p>
                              ) : null}
                              {e.transactionId ? (
                                <Link
                                  href={`/finance/transactions/${e.transactionId}`}
                                  className="text-[0.75rem] font-medium text-primary hover:underline"
                                >
                                  In ledger{e.accountName ? ` · ${e.accountName}` : ''} →
                                </Link>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <MoneyText
                              amount={meta.flow === 'out' ? `-${e.amount}` : e.amount}
                              currency={e.currency}
                              showPlusSign={meta.flow === 'in'}
                              className={cn(
                                'text-[0.9375rem] font-semibold',
                                meta.flow === 'out' ? 'text-danger' : 'text-success',
                              )}
                            />
                            <button
                              type="button"
                              onClick={() => setDeleteEntryTarget(e)}
                              aria-label={`Delete entry of ${e.amount} ${e.currency} on ${e.entryDate}`}
                              className="cursor-pointer rounded p-1 text-text-tertiary hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {entriesTruncated ? (
                  <p className="mt-3 text-[0.75rem] text-warning">
                    Showing your most recent 5,000 entries; older balances may be incomplete.
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Link
              href={`/finance/monthly?month=${month}`}
              className={buttonVariants({ variant: 'secondary', className: 'w-full' })}
            >
              Open full monthly expense report for {monthRange.label} →
            </Link>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteEntryTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteEntryTarget(null);
        }}
        title="Delete this entry?"
        description={
          deleteEntryTarget?.transactionId
            ? 'This entry was also recorded in your account ledger. Both the entry and its linked transaction will be deleted, restoring the account balance.'
            : 'This permanently removes the entry and updates balances.'
        }
        confirmLabel="Delete entry"
        destructive
        isLoading={deleting}
        onConfirm={handleDeleteEntry}
      />

      <ConfirmDialog
        open={deletePersonTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeletePersonTarget(null);
        }}
        title={`Remove "${deletePersonTarget?.name ?? ''}"?`}
        description="All of this person's money entries will be deleted. Any expenses/income already recorded in your account ledger are kept so account balances stay correct."
        confirmLabel="Remove person"
        destructive
        confirmTextRequired="DELETE"
        isLoading={deleting}
        onConfirm={handleDeletePerson}
      />
    </div>
  );
}
