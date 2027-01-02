'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, History, Paperclip, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  deleteTransactionAction,
  updateTransactionAction,
} from '@/features/finance/server/actions';
import {
  attachDocumentAction,
  detachDocumentAction,
} from '@/features/vault/server/documents-actions';
import { formatBytes } from '@/features/vault/domain/files';
import type { DocumentRow } from '@/features/vault/server/documents-queries';
import { PAYMENT_METHODS } from '@/features/finance/components/finance-labels';
import {
  PAYMENT_METHOD_LABELS,
  TRANSACTION_SOURCE_LABELS,
} from '@/features/finance/components/finance-labels';
import type {
  AccountWithBalance,
  CategoryRow,
  TransactionItem,
} from '@/features/finance/server/queries';
import type { CashflowKind, Database, PaymentMethod } from '@/types/database';

export function TransactionDetailClient({
  transaction,
  auditLogs,
  accounts,
  categories,
  attachments,
  availableDocuments,
}: {
  transaction: TransactionItem;
  auditLogs: Database['public']['Tables']['audit_logs']['Row'][];
  accounts: AccountWithBalance[];
  categories: CategoryRow[];
  attachments: DocumentRow[];
  availableDocuments: DocumentRow[];
}) {
  const router = useRouter();
  const [type, setType] = React.useState<CashflowKind>(transaction.type);
  const [accountId, setAccountId] = React.useState(transaction.accountId);
  const [categoryId, setCategoryId] = React.useState(transaction.categoryId ?? '');
  const [amount, setAmount] = React.useState(transaction.amount);
  const [transactionDate, setTransactionDate] = React.useState(transaction.transactionDate);
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod | ''>(
    transaction.paymentMethod ?? '',
  );
  const [description, setDescription] = React.useState(transaction.description);
  const [notes, setNotes] = React.useState(transaction.notes);
  const [tagsRaw, setTagsRaw] = React.useState(transaction.tags.join(', '));
  const [saving, setSaving] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [selectedDocId, setSelectedDocId] = React.useState('');
  const [attaching, setAttaching] = React.useState(false);

  const attachedIds = new Set(attachments.map((d) => d.id));
  const attachableDocs = availableDocuments.filter((d) => !attachedIds.has(d.id));

  const handleAttachDoc = async () => {
    if (!selectedDocId) return;
    setAttaching(true);
    const res = await attachDocumentAction({
      target: 'transaction',
      targetId: transaction.id,
      documentId: selectedDocId,
    });
    setAttaching(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setSelectedDocId('');
    toast.success('Document attached to transaction.');
    router.refresh();
  };

  const handleDetachDoc = async (documentId: string) => {
    const res = await detachDocumentAction({
      target: 'transaction',
      targetId: transaction.id,
      documentId,
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Attachment removed.');
    router.refresh();
  };

  const selectedAccount = accounts.find((a) => a.id === accountId);
  const matchingCategories = categories.filter(
    (c) => (!c.archived_at || c.id === categoryId) && c.kind === type,
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateTransactionAction({
      id: transaction.id,
      accountId,
      categoryId: categoryId || null,
      type,
      amount,
      transactionDate,
      paymentMethod: paymentMethod || null,
      description,
      notes,
      tags: tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Transaction updated.');
    router.refresh();
  };

  const handleDelete = async () => {
    setDeleting(true);
    const res = await deleteTransactionAction({ id: transaction.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      setDeleteOpen(false);
      return;
    }
    toast.success('Transaction deleted.');
    router.push('/finance/transactions');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/finance/transactions"
          className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Transactions
        </Link>
        <div className="flex items-center gap-2">
          <Badge variant="default">{TRANSACTION_SOURCE_LABELS[transaction.source]}</Badge>
          <Button type="button" variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Edit Transaction</CardTitle>
            <CardDescription>
              All changes are audited automatically in PostgreSQL.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSave(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tx-type">Type</Label>
                <Select
                  id="tx-type"
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value as CashflowKind);
                    setCategoryId('');
                  }}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-amount" requiredIndicator>
                  Amount ({selectedAccount?.currency ?? transaction.currency})
                </Label>
                <Input
                  id="tx-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-account" requiredIndicator>
                  Account
                </Label>
                <Select
                  id="tx-account"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-cat">Category</Label>
                <Select
                  id="tx-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">Uncategorized</option>
                  {matchingCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-date" requiredIndicator>
                  Transaction date
                </Label>
                <Input
                  id="tx-date"
                  type="date"
                  value={transactionDate}
                  onChange={(e) => setTransactionDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-method">Payment method</Label>
                <Select
                  id="tx-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | '')}
                >
                  <option value="">Unspecified</option>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tx-desc">Description</Label>
                <Input
                  id="tx-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tx-tags">Tags (comma-separated)</Label>
                <Input
                  id="tx-tags"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tx-notes">Notes</Label>
                <Textarea
                  id="tx-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" isLoading={saving} loadingLabel="Saving…">
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save transaction
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          {/* Receipts & Attachments (FIN-15) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-primary" aria-hidden="true" />
                Receipts &amp; Attachments ({attachments.length})
              </CardTitle>
              <CardDescription>
                Link private Vault receipts or invoices.{' '}
                <Link
                  href="/vault/documents?kind=receipt"
                  className="font-medium text-primary hover:underline"
                >
                  Upload receipt
                </Link>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {attachableDocs.length > 0 ? (
                <div className="flex gap-2">
                  <Select
                    aria-label="Choose a Vault document to attach"
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    className="flex-1 text-xs"
                  >
                    <option value="">Select Vault document…</option>
                    {attachableDocs.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.name}
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={!selectedDocId || attaching}
                    onClick={() => void handleAttachDoc()}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Attach
                  </Button>
                </div>
              ) : null}

              {attachments.length === 0 ? (
                <p className="text-[0.8125rem] text-text-secondary">
                  No documents attached to this transaction yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {attachments.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-[10px] border border-border px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/vault/documents/${doc.id}`}
                          className="block truncate font-medium text-text-primary hover:text-primary"
                        >
                          {doc.name}
                        </Link>
                        <span className="text-text-tertiary">{formatBytes(doc.size_bytes)}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <a
                          href={`/api/vault/documents/${doc.id}/download`}
                          className={buttonVariants({ variant: 'ghost', size: 'icon' })}
                          aria-label={`Download ${doc.name}`}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Detach ${doc.name}`}
                          onClick={() => void handleDetachDoc(doc.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-text-secondary hover:text-danger" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Audit History */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-primary" aria-hidden="true" />
                Audit Trail ({auditLogs.length})
              </CardTitle>
              <CardDescription>Immutable log of financial mutations.</CardDescription>
            </CardHeader>
            <CardContent>
              {auditLogs.length === 0 ? (
                <p className="text-[0.875rem] text-text-secondary">No audit events recorded.</p>
              ) : (
                <ul className="space-y-3 text-[0.8125rem]">
                  {auditLogs.map((log) => (
                    <li key={log.id} className="rounded-[10px] border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="default">{log.action}</Badge>
                        <span className="text-[0.75rem] text-text-tertiary">
                          {new Date(log.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[0.75rem] text-text-secondary">Actor: {log.actor}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this transaction?"
        description="This removes the transaction and recalculates your account balance and budgets."
        confirmLabel="Delete transaction"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
