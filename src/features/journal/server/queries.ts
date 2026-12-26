import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Database, MoodLevel } from '@/types/database';

export type JournalEntryRow = Database['public']['Tables']['journal_entries']['Row'];

export async function listJournalEntries(filters?: {
  q?: string;
  mood?: MoodLevel;
  favoriteOnly?: boolean;
  tag?: string;
  date?: string;
  limit?: number;
}): Promise<JournalEntryRow[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('journal_entries')
    .select('*')
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(filters?.limit ?? 100);

  if (filters?.mood) query = query.eq('mood', filters.mood);
  if (filters?.favoriteOnly) query = query.eq('is_favorite', true);
  if (filters?.date) query = query.eq('entry_date', filters.date);
  if (filters?.tag && filters.tag.trim()) {
    query = query.contains('tags', [filters.tag.trim().toLowerCase()]);
  }
  if (filters?.q && filters.q.trim()) {
    const safeLike = `%${filters.q.trim().replace(/[%_\\]/g, '\\$&')}%`;
    query = query.or(`title.ilike.${safeLike},content_md.ilike.${safeLike}`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function getJournalEntry(id: string): Promise<JournalEntryRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('journal_entries')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getJournalMonthCounts(
  year: number,
  month1Based: number,
): Promise<{
  counts: Record<string, number>;
  entries: JournalEntryRow[];
}> {
  const supabase = await createSupabaseServerClient();
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  const from = `${year}-${pad2(month1Based)}-01`;
  const to = `${year}-${pad2(month1Based)}-${pad2(lastDay)}`;

  const { data, error } = await supabase
    .from('journal_entries')
    .select('*')
    .gte('entry_date', from)
    .lte('entry_date', to)
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  const rows = data ?? [];
  const counts: Record<string, number> = {};
  for (const r of rows) {
    counts[r.entry_date] = (counts[r.entry_date] ?? 0) + 1;
  }
  return { counts, entries: rows };
}

export async function getRecentJournalSummary() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('journal_entries')
    .select('id, entry_date, title, mood, is_favorite, updated_at')
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(5);
  if (error) throw error;
  return data ?? [];
}
