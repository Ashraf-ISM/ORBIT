'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Archive, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  archiveCategoryAction,
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from '@/features/finance/server/actions';
import { CHART_COLORS } from '@/features/finance/components/finance-labels';
import { chartColorVar } from '@/features/finance/components/finance-labels';
import type { CategoryRow } from '@/features/finance/server/queries';
import type { CashflowKind } from '@/types/database';

export function CategoriesClient({ categories }: { categories: CategoryRow[] }) {
  const router = useRouter();
  const [name, setName] = React.useState('');
  const [kind, setKind] = React.useState<CashflowKind>('expense');
  const [color, setColor] = React.useState<(typeof CHART_COLORS)[number]>('chart-1');
  const [isDebtRepayment, setIsDebtRepayment] = React.useState(false);
  const [creating, setCreating] = React.useState(false);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editColor, setEditColor] = React.useState<(typeof CHART_COLORS)[number]>('chart-1');
  const [deleteTarget, setDeleteTarget] = React.useState<CategoryRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const expenseCats = categories.filter((c) => c.kind === 'expense');
  const incomeCats = categories.filter((c) => c.kind === 'income');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    const res = await createCategoryAction({
      name,
      kind,
      icon: 'tag',
      color,
      isDebtRepayment: kind === 'expense' ? isDebtRepayment : false,
    });
    setCreating(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Category "${res.data.name}" added.`);
    setName('');
    setIsDebtRepayment(false);
    router.refresh();
  };

  const startEdit = (cat: CategoryRow) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor((CHART_COLORS.includes(cat.color as (typeof CHART_COLORS)[number]) ? cat.color : 'chart-1') as (typeof CHART_COLORS)[number]);
  };

  const saveEdit = async (cat: CategoryRow) => {
    const res = await updateCategoryAction({
      id: cat.id,
      name: editName,
      icon: cat.icon,
      color: editColor,
      isDebtRepayment: cat.is_debt_repayment,
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Category updated.');
    setEditingId(null);
    router.refresh();
  };

  const handleArchiveToggle = async (cat: CategoryRow) => {
    const res = await archiveCategoryAction({ id: cat.id, archive: !cat.archived_at });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(cat.archived_at ? 'Category restored.' : 'Category archived.');
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteCategoryAction({ id: deleteTarget.id });
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Category deleted.');
    router.refresh();
  };

  const renderGroup = (title: string, items: CategoryRow[]) => (
    <Card>
      <CardHeader>
        <CardTitle>
          {title} ({items.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border/70">
          {items.map((cat) => (
            <li key={cat.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              {editingId === cat.id ? (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="max-w-[14rem]"
                    aria-label="Category name"
                  />
                  <Select
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value as (typeof CHART_COLORS)[number])}
                    className="w-32"
                    aria-label="Category color"
                  >
                    {CHART_COLORS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                  <Button type="button" size="sm" onClick={() => void saveEdit(cat)}>
                    Save
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: chartColorVar(cat.color) }}
                      aria-hidden="true"
                    />
                    <span
                      className={
                        cat.archived_at
                          ? 'text-[0.875rem] text-text-tertiary line-through'
                          : 'text-[0.875rem] font-medium text-text-primary'
                      }
                    >
                      {cat.name}
                    </span>
                    {cat.is_default ? <Badge variant="default">Default</Badge> : null}
                    {cat.is_debt_repayment ? <Badge variant="warning">Debt EMI</Badge> : null}
                    {cat.archived_at ? <Badge variant="default">Archived</Badge> : null}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => startEdit(cat)}>
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={cat.archived_at ? `Restore ${cat.name}` : `Archive ${cat.name}`}
                      onClick={() => void handleArchiveToggle(cat)}
                      className="h-8 w-8 min-h-8 min-w-8"
                    >
                      {cat.archived_at ? (
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </Button>
                    {!cat.is_default ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${cat.name}`}
                        onClick={() => setDeleteTarget(cat)}
                        className="h-8 w-8 min-h-8 min-w-8 text-text-secondary hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Add Custom Category</CardTitle>
          <CardDescription>
            14 canonical expense and income categories are seeded automatically; add custom ones here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleCreate(e)} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[12rem] flex-1 space-y-1.5">
              <Label htmlFor="cat-name" requiredIndicator>
                Name
              </Label>
              <Input
                id="cat-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Subscriptions, Gym, Side Project"
                required
              />
            </div>
            <div className="w-36 space-y-1.5">
              <Label htmlFor="cat-kind">Kind</Label>
              <Select
                id="cat-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as CashflowKind)}
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </Select>
            </div>
            <div className="w-32 space-y-1.5">
              <Label htmlFor="cat-color">Color</Label>
              <Select
                id="cat-color"
                value={color}
                onChange={(e) => setColor(e.target.value as (typeof CHART_COLORS)[number])}
              >
                {CHART_COLORS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            {kind === 'expense' ? (
              <label className="flex h-10 cursor-pointer items-center gap-2 text-[0.8125rem] text-text-secondary">
                <input
                  type="checkbox"
                  checked={isDebtRepayment}
                  onChange={(e) => setIsDebtRepayment(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Debt repayment</span>
              </label>
            ) : null}
            <Button type="submit" isLoading={creating}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add category
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {renderGroup('Expense Categories', expenseCats)}
        {renderGroup('Income Categories', incomeCats)}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete category "${deleteTarget?.name ?? ''}"?`}
        description="Unused custom categories can be deleted permanently; referenced categories must be archived instead."
        confirmLabel="Delete category"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
