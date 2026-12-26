import { NextResponse, type NextRequest } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { isValidLocalDate, todayLocal } from '@/lib/dates';
import { enforceRateLimit } from '@/lib/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { toDecimalString } from '@/features/finance/domain/calculations';
import { serializeTransactionsCsv } from '@/features/finance/domain/csv';

export async function GET(request: NextRequest) {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!ctx.consentsComplete) {
    return NextResponse.json({ error: 'Onboarding consent required.' }, { status: 403 });
  }

  try {
    await enforceRateLimit({
      key: `finance.export:${ctx.user.id}`,
      max: 10,
      windowSec: 60,
    });
  } catch {
    return NextResponse.json(
      { error: 'Too many exports. Please wait a minute and try again.' },
      { status: 429 },
    );
  }

  const sp = request.nextUrl.searchParams;
  const from = sp.get('from');
  const to = sp.get('to');
  const accountId = sp.get('accountId');
  const categoryId = sp.get('categoryId');
  const type = sp.get('type');
  const q = sp.get('q');
  const tag = sp.get('tag');

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('transactions')
    .select(
      'transaction_date, type, amount, currency, account_id, category_id, payment_method, description, notes, tags',
    )
    .order('transaction_date', { ascending: false })
    .order('id', { ascending: false })
    .limit(10_000);

  if (from && isValidLocalDate(from)) query = query.gte('transaction_date', from);
  if (to && isValidLocalDate(to)) query = query.lte('transaction_date', to);
  if (accountId && /^[0-9a-f-]{36}$/i.test(accountId)) query = query.eq('account_id', accountId);
  if (categoryId === 'uncategorized') {
    query = query.is('category_id', null);
  } else if (categoryId && /^[0-9a-f-]{36}$/i.test(categoryId)) {
    query = query.eq('category_id', categoryId);
  }
  if (type === 'income' || type === 'expense') query = query.eq('type', type);
  if (tag && tag.trim()) query = query.contains('tags', [tag.trim().toLowerCase()]);
  if (q && q.trim()) {
    const safeLike = `%${q.trim().replace(/[%_\\]/g, '\\$&')}%`;
    query = query.or(`description.ilike.${safeLike},notes.ilike.${safeLike}`);
  }

  const [txRes, accRes, catRes] = await Promise.all([
    query,
    supabase.from('finance_accounts').select('id, name'),
    supabase.from('finance_categories').select('id, name'),
  ]);

  if (txRes.error) {
    return NextResponse.json({ error: 'Unable to export transactions.' }, { status: 500 });
  }

  const accMap = new Map((accRes.data ?? []).map((a) => [a.id, a.name]));
  const catMap = new Map((catRes.data ?? []).map((c) => [c.id, c.name]));

  const csv = serializeTransactionsCsv(
    (txRes.data ?? []).map((r) => ({
      transactionDate: r.transaction_date,
      type: r.type,
      amount: toDecimalString(r.amount),
      currency: r.currency.trim(),
      accountName: accMap.get(r.account_id) ?? '',
      categoryName: r.category_id ? (catMap.get(r.category_id) ?? '') : 'Uncategorized',
      paymentMethod: r.payment_method ?? '',
      description: r.description,
      notes: r.notes,
      tags: r.tags ?? [],
    })),
  );

  const stamp = todayLocal(ctx.profile.timezone);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="orbit-transactions-${stamp}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
