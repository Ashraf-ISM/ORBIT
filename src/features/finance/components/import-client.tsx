'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MoneyText } from '@/components/shared/money-text';
import { mapCsvRows, type CsvDateFormat } from '@/features/finance/domain/csv';
import {
  commitCsvImportAction,
  undoImportBatchAction,
} from '@/features/finance/server/actions';
import type {
  AccountWithBalance,
  CategoryRow,
  ImportBatchRow,
} from '@/features/finance/server/queries';

interface PreviewResponse {
  previewId: string;
  fileName: string;
  headers: string[];
  sampleRows: string[][];
  rowCount: number;
  expiresAt: string;
  remainingQuota: number | null;
}

export function ImportClient({
  accounts,
  categories,
  batches,
  remainingQuotaInitial,
  serverNowIso,
}: {
  accounts: AccountWithBalance[];
  categories: CategoryRow[];
  batches: ImportBatchRow[];
  remainingQuotaInitial: number | null;
  serverNowIso: string;
}) {
  const router = useRouter();
  const activeAccounts = accounts.filter((a) => a.isActive);
  const expenseCats = categories.filter((c) => !c.archived_at && c.kind === 'expense');
  const incomeCats = categories.filter((c) => !c.archived_at && c.kind === 'income');

  const [uploading, setUploading] = React.useState(false);
  const [preview, setPreview] = React.useState<PreviewResponse | null>(null);

  const [accountId, setAccountId] = React.useState(activeAccounts[0]?.id ?? '');
  const [mode, setMode] = React.useState<'single_amount' | 'debit_credit'>('debit_credit');
  const [dateColumn, setDateColumn] = React.useState(0);
  const [descriptionColumn, setDescriptionColumn] = React.useState(1);
  const [amountColumn, setAmountColumn] = React.useState(2);
  const [typeColumn, setTypeColumn] = React.useState<number>(-1);
  const [withdrawalColumn, setWithdrawalColumn] = React.useState(2);
  const [depositColumn, setDepositColumn] = React.useState(3);
  const [categoryColumn, setCategoryColumn] = React.useState<number>(-1);
  const [notesColumn, setNotesColumn] = React.useState<number>(-1);
  const [dateFormat, setDateFormat] = React.useState<CsvDateFormat>('auto');
  const [skipDuplicates, setSkipDuplicates] = React.useState(true);
  const [defaultExpenseCategoryId, setDefaultExpenseCategoryId] = React.useState('');
  const [defaultIncomeCategoryId, setDefaultIncomeCategoryId] = React.useState('');
  const [committing, setCommitting] = React.useState(false);

  const [undoTarget, setUndoTarget] = React.useState<ImportBatchRow | null>(null);
  const [undoing, setUndoing] = React.useState(false);

  const selectedAccount = activeAccounts.find((a) => a.id === accountId);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const fd = new FormData();
      fd.set('file', file);
      const res = await fetch('/api/finance/import/preview', { method: 'POST', body: fd });
      const data = (await res.json()) as PreviewResponse & { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? 'Failed to parse CSV file.');
        return;
      }

      setPreview(data);

      // Smart column auto-detection (including Indian bank statements: Withdrawal / Deposit)
      const lower = data.headers.map((h) => h.toLowerCase());
      const findIdx = (terms: string[]) =>
        lower.findIndex((h) => terms.some((t) => h.includes(t)));

      const dIdx = findIdx(['date', 'txn date', 'value dt']);
      const descIdx = findIdx(['narration', 'description', 'particulars', 'merchant', 'memo']);
      const wIdx = findIdx(['withdrawal', 'debit', 'dr amt', 'paid out']);
      const depIdx = findIdx(['deposit', 'credit', 'cr amt', 'paid in']);
      const amtIdx = findIdx(['amount', 'amt', 'value']);
      const typeIdx = findIdx(['type', 'cr/dr', 'dr/cr']);
      const catIdx = findIdx(['category']);

      setDateColumn(dIdx >= 0 ? dIdx : 0);
      setDescriptionColumn(descIdx >= 0 ? descIdx : Math.min(1, data.headers.length - 1));

      if (wIdx >= 0 && depIdx >= 0) {
        setMode('debit_credit');
        setWithdrawalColumn(wIdx);
        setDepositColumn(depIdx);
      } else {
        setMode('single_amount');
        setAmountColumn(amtIdx >= 0 ? amtIdx : Math.min(2, data.headers.length - 1));
        setTypeColumn(typeIdx);
      }
      setCategoryColumn(catIdx);
      toast.success(`Loaded ${data.rowCount} rows from ${data.fileName}.`);
    } catch {
      toast.error('Network error while uploading CSV.');
    } finally {
      setUploading(false);
    }
  };

  const sampleMapped =
    preview && selectedAccount
      ? mapCsvRows({
          rows: preview.sampleRows,
          mapping: {
            mode,
            dateColumn,
            descriptionColumn,
            amountColumn: mode === 'single_amount' ? amountColumn : null,
            typeColumn: mode === 'single_amount' && typeColumn >= 0 ? typeColumn : null,
            withdrawalColumn: mode === 'debit_credit' ? withdrawalColumn : null,
            depositColumn: mode === 'debit_credit' ? depositColumn : null,
            categoryColumn: categoryColumn >= 0 ? categoryColumn : null,
            notesColumn: notesColumn >= 0 ? notesColumn : null,
            dateFormat,
            defaultType: 'expense',
          },
          accountId: selectedAccount.id,
          accountCurrency: selectedAccount.currency,
          accountOpeningBalanceDate: selectedAccount.openingBalanceDate,
        })
      : null;

  const handleCommit = async () => {
    if (!preview || !selectedAccount) return;
    setCommitting(true);
    const res = await commitCsvImportAction({
      previewId: preview.previewId,
      accountId: selectedAccount.id,
      mode,
      dateColumn,
      descriptionColumn,
      amountColumn: mode === 'single_amount' ? amountColumn : null,
      typeColumn: mode === 'single_amount' && typeColumn >= 0 ? typeColumn : null,
      withdrawalColumn: mode === 'debit_credit' ? withdrawalColumn : null,
      depositColumn: mode === 'debit_credit' ? depositColumn : null,
      categoryColumn: categoryColumn >= 0 ? categoryColumn : null,
      notesColumn: notesColumn >= 0 ? notesColumn : null,
      dateFormat,
      defaultType: 'expense',
      defaultExpenseCategoryId: defaultExpenseCategoryId || null,
      defaultIncomeCategoryId: defaultIncomeCategoryId || null,
      skipDuplicates,
    });
    setCommitting(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    toast.success(
      `Imported ${res.data.importedCount} transactions (${res.data.skippedCount} duplicate(s), ${res.data.errorCount} invalid row(s) skipped).`,
    );
    setPreview(null);
    router.refresh();
  };

  const handleUndo = async () => {
    if (!undoTarget) return;
    setUndoing(true);
    const res = await undoImportBatchAction({ batchId: undoTarget.id });
    setUndoing(false);
    setUndoTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Undid import batch and removed ${res.data.deletedCount} transactions.`);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {/* Step 1: Upload */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden="true" />
                Import Bank or Statement CSV
              </CardTitle>
              <CardDescription>
                Supports Indian bank statements (separate Withdrawal &amp; Deposit columns,
                DD/MM/YYYY) as well as standard single-amount CSV exports. Max 5 MB.
              </CardDescription>
            </div>
            {remainingQuotaInitial !== null ? (
              <Badge variant="default">
                {remainingQuotaInitial.toLocaleString()} import rows left this month
              </Badge>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {activeAccounts.length === 0 ? (
            <p className="text-[0.875rem] text-text-secondary">
              Create at least one active finance account before importing transactions.
            </p>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-[12px] border border-dashed border-border-strong bg-surface-sunken/40 px-6 py-8 text-center hover:border-primary">
              <Upload className="h-6 w-6 text-primary" aria-hidden="true" />
              <span className="mt-2 text-[0.875rem] font-medium text-text-primary">
                {uploading ? 'Parsing CSV…' : 'Choose a .csv statement file'}
              </span>
              <span className="mt-1 text-[0.75rem] text-text-secondary">
                Preview stored securely for 30 minutes before committing
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                disabled={uploading}
                onChange={(e) => void handleFileUpload(e)}
                className="sr-only"
              />
            </label>
          )}
        </CardContent>
      </Card>

      {/* Step 2: Column Mapping & Sample Preview */}
      {preview && selectedAccount ? (
        <Card className="border-primary/40">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Map Columns — {preview.fileName}</CardTitle>
                <CardDescription>
                  {preview.rowCount} data row(s) detected. Showing live validation on the first{' '}
                  {preview.sampleRows.length} rows.
                </CardDescription>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setPreview(null)}>
                Cancel
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="imp-acc">Target account</Label>
                <Select
                  id="imp-acc"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency} · opens {a.openingBalanceDate})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imp-mode">Amount format</Label>
                <Select
                  id="imp-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'single_amount' | 'debit_credit')}
                >
                  <option value="debit_credit">Separate Withdrawal &amp; Deposit (Indian banks)</option>
                  <option value="single_amount">Single Amount column (+ optional Type)</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imp-datefmt">Date format</Label>
                <Select
                  id="imp-datefmt"
                  value={dateFormat}
                  onChange={(e) => setDateFormat(e.target.value as CsvDateFormat)}
                >
                  <option value="auto">Auto-detect (prefers DD/MM/YYYY &amp; ISO)</option>
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imp-datecol">Date column</Label>
                <Select
                  id="imp-datecol"
                  value={String(dateColumn)}
                  onChange={(e) => setDateColumn(Number(e.target.value))}
                >
                  {preview.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imp-desccol">Description / Narration column</Label>
                <Select
                  id="imp-desccol"
                  value={String(descriptionColumn)}
                  onChange={(e) => setDescriptionColumn(Number(e.target.value))}
                >
                  {preview.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>

              {mode === 'debit_credit' ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="imp-wcol">Withdrawal / Debit column</Label>
                    <Select
                      id="imp-wcol"
                      value={String(withdrawalColumn)}
                      onChange={(e) => setWithdrawalColumn(Number(e.target.value))}
                    >
                      {preview.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="imp-dcol">Deposit / Credit column</Label>
                    <Select
                      id="imp-dcol"
                      value={String(depositColumn)}
                      onChange={(e) => setDepositColumn(Number(e.target.value))}
                    >
                      {preview.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </Select>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="imp-amtcol">Amount column</Label>
                    <Select
                      id="imp-amtcol"
                      value={String(amountColumn)}
                      onChange={(e) => setAmountColumn(Number(e.target.value))}
                    >
                      {preview.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="imp-typecol">Type column (optional CR/DR)</Label>
                    <Select
                      id="imp-typecol"
                      value={String(typeColumn)}
                      onChange={(e) => setTypeColumn(Number(e.target.value))}
                    >
                      <option value="-1">Infer from +/- sign</option>
                      {preview.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </Select>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="imp-catcol">Category column (optional)</Label>
                <Select
                  id="imp-catcol"
                  value={String(categoryColumn)}
                  onChange={(e) => setCategoryColumn(Number(e.target.value))}
                >
                  <option value="-1">None</option>
                  {preview.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imp-def-exp">Default expense category</Label>
                <Select
                  id="imp-def-exp"
                  value={defaultExpenseCategoryId}
                  onChange={(e) => setDefaultExpenseCategoryId(e.target.value)}
                >
                  <option value="">Uncategorized</option>
                  {expenseCats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imp-def-inc">Default income category</Label>
                <Select
                  id="imp-def-inc"
                  value={defaultIncomeCategoryId}
                  onChange={(e) => setDefaultIncomeCategoryId(e.target.value)}
                >
                  <option value="">Uncategorized</option>
                  {incomeCats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imp-notescol">Notes column (optional)</Label>
                <Select
                  id="imp-notescol"
                  value={String(notesColumn)}
                  onChange={(e) => setNotesColumn(Number(e.target.value))}
                >
                  <option value="-1">None</option>
                  {preview.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-[0.8125rem] text-text-secondary">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Skip rows already imported (SHA-256 duplicate detection)</span>
            </label>

            {/* Sample Validation Table */}
            {sampleMapped ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-[0.8125rem]">
                  <Badge variant="success">{sampleMapped.validRows.length} valid in sample</Badge>
                  {sampleMapped.errors.length > 0 ? (
                    <Badge variant="danger">{sampleMapped.errors.length} error(s) in sample</Badge>
                  ) : null}
                </div>

                {sampleMapped.validRows.length > 0 ? (
                  <div className="overflow-x-auto rounded-[10px] border border-border">
                    <table className="w-full text-left text-[0.8125rem]">
                      <thead className="border-b border-border bg-surface-sunken/50 text-text-tertiary">
                        <tr>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2">Description</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {sampleMapped.validRows.slice(0, 8).map((row) => (
                          <tr key={row.rowIndex}>
                            <td className="px-3 py-2 tabular-nums">{row.transactionDate}</td>
                            <td className="px-3 py-2">
                              <Badge variant={row.type === 'income' ? 'success' : 'default'}>
                                {row.type}
                              </Badge>
                            </td>
                            <td className="max-w-[18rem] truncate px-3 py-2">{row.description}</td>
                            <td className="px-3 py-2 text-right">
                              <MoneyText amount={row.amount} currency={selectedAccount.currency} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {sampleMapped.errors.length > 0 ? (
                  <div className="rounded-[10px] border border-danger/30 bg-danger-soft/30 p-3 text-[0.75rem] text-danger">
                    <p className="font-semibold">Sample row warnings (skipped on commit):</p>
                    <ul className="mt-1 list-disc pl-4">
                      {sampleMapped.errors.slice(0, 5).map((err) => (
                        <li key={err.rowIndex}>
                          Row {err.rowIndex}: {err.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex justify-end">
              <Button
                type="button"
                isLoading={committing}
                loadingLabel="Importing…"
                onClick={() => void handleCommit()}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Commit import ({preview.rowCount} rows)
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Recent Import Batches with 24h Undo */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Import Batches</CardTitle>
          <CardDescription>
            Committed imports can be undone atomically within 24 hours.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {batches.length === 0 ? (
            <p className="text-[0.875rem] text-text-secondary">No CSV imports yet.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {batches.map((b) => {
                const canUndo =
                  b.status === 'committed' &&
                  new Date(b.undo_deadline).getTime() > new Date(serverNowIso).getTime();
                return (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[0.875rem] font-medium text-text-primary">
                          {b.file_name}
                        </span>
                        <Badge variant={b.status === 'committed' ? 'success' : 'default'}>
                          {b.status}
                        </Badge>
                      </div>
                      <p className="text-[0.75rem] text-text-secondary">
                        {b.imported_count} imported · {b.skipped_count} skipped ·{' '}
                        {new Date(b.created_at).toLocaleString()}
                      </p>
                    </div>
                    {canUndo ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setUndoTarget(b)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Undo import
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={undoTarget !== null}
        onOpenChange={(open) => {
          if (!open) setUndoTarget(null);
        }}
        title={`Undo import "${undoTarget?.file_name ?? ''}"?`}
        description="This permanently deletes all transactions created by this batch and restores your account balance."
        confirmLabel="Undo import"
        destructive
        isLoading={undoing}
        onConfirm={handleUndo}
      />
    </div>
  );
}
