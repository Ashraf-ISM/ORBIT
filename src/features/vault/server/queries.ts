import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';
import { addDaysYmd } from '@/features/growth/domain/habits';

export type NoteFolderRow = Database['public']['Tables']['note_folders']['Row'];
export type NoteRow = Database['public']['Tables']['notes']['Row'];
export type NoteVersionRow = Database['public']['Tables']['note_versions']['Row'];

export async function listNoteFolders(): Promise<NoteFolderRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('note_folders')
    .select('*')
    .order('sort_key', { ascending: true })
    .order('name', { ascending: true });
  return data ?? [];
}

export async function listNotes(filters?: {
  folderId?: string | null;
  q?: string;
  tag?: string;
  onlyFavorites?: boolean;
  archived?: boolean;
  limit?: number;
}): Promise<NoteRow[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('notes')
    .select('*')
    .order('is_pinned', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(filters?.limit ?? 100);

  if (filters?.archived) {
    query = query.not('archived_at', 'is', null);
  } else {
    query = query.is('archived_at', null);
  }

  if (filters?.folderId === 'unfiled') {
    query = query.is('folder_id', null);
  } else if (filters?.folderId) {
    query = query.eq('folder_id', filters.folderId);
  }

  if (filters?.onlyFavorites) {
    query = query.eq('is_favorite', true);
  }

  if (filters?.tag) {
    query = query.contains('tags', [filters.tag.toLowerCase()]);
  }

  const { data } = await query;
  let rows = data ?? [];

  if (filters?.q && filters.q.trim()) {
    const needle = filters.q.trim().toLowerCase();
    rows = rows.filter(
      (n) =>
        n.title.toLowerCase().includes(needle) ||
        n.content_md.toLowerCase().includes(needle) ||
        n.tags.some((t) => t.includes(needle)),
    );
  }

  return rows;
}

export async function getNoteDetail(id: string): Promise<{
  note: NoteRow;
  versions: NoteVersionRow[];
  folders: NoteFolderRow[];
} | null> {
  const supabase = await createSupabaseServerClient();
  const { data: note } = await supabase.from('notes').select('*').eq('id', id).maybeSingle();
  if (!note) return null;

  const [{ data: versions }, folders] = await Promise.all([
    supabase
      .from('note_versions')
      .select('*')
      .eq('note_id', note.id)
      .order('created_at', { ascending: false })
      .order('revision', { ascending: false })
      .limit(50),
    listNoteFolders(),
  ]);

  return {
    note,
    versions: versions ?? [],
    folders,
  };
}

export async function getNotesRecentSummary(todayLocal: string) {
  const supabase = await createSupabaseServerClient();
  const weekAgoIso = new Date(`${addDaysYmd(todayLocal, -7)}T00:00:00.000Z`).toISOString();

  const [{ data: recent }, { count: updatedLast7Days }] = await Promise.all([
    supabase
      .from('notes')
      .select('id, title, is_pinned, is_favorite, tags, updated_at')
      .is('archived_at', null)
      .order('updated_at', { ascending: false })
      .limit(5),
    supabase
      .from('notes')
      .select('id', { count: 'exact', head: true })
      .is('archived_at', null)
      .gte('updated_at', weekAgoIso),
  ]);

  return {
    recent: recent ?? [],
    updatedLast7Days: updatedLast7Days ?? 0,
  };
}
