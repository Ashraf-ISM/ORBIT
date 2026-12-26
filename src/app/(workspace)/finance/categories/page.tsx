import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { listCategories } from '@/features/finance/server/queries';
import { CategoriesClient } from '@/features/finance/components/categories-client';

export const metadata: Metadata = { title: 'Finance Categories' };

export default async function FinanceCategoriesPage() {
  await requireWorkspaceContext();
  const categories = await listCategories(true);

  return <CategoriesClient categories={categories} />;
}
