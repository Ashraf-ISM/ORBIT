import 'server-only';
import { getEntitlements } from '@/lib/entitlements';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { computeStorageQuotaState } from '@/features/vault/domain/files';
import type { Database, DocumentKind } from '@/types/database';

export type DocumentRow = Database['public']['Tables']['documents']['Row'];
export type DocumentFolderRow = Database['public']['Tables']['document_folders']['Row'];
export type ExportJobRow = Database['public']['Tables']['export_jobs']['Row'];

export async function listDocumentFolders(): Promise<DocumentFolderRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('document_folders')
    .select('*')
    .order('sort_key', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function listDocuments(filters?: {
  folderId?: string | 'root';
  kind?: DocumentKind;
  q?: string;
}): Promise<DocumentRow[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('documents')
    .select('*')
    .eq('status', 'ready')
    .order('created_at', { ascending: false })
    .limit(200);

  if (filters?.folderId === 'root') {
    query = query.is('folder_id', null);
  } else if (filters?.folderId) {
    query = query.eq('folder_id', filters.folderId);
  }
  if (filters?.kind) {
    query = query.eq('kind', filters.kind);
  }
  if (filters?.q && filters.q.trim()) {
    const safeLike = `%${filters.q.trim().replace(/[%_\\]/g, '\\$&')}%`;
    query = query.or(`name.ilike.${safeLike},extracted_text.ilike.${safeLike}`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function getDocumentDetail(id: string): Promise<DocumentRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('id', id)
    .eq('status', 'ready')
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getVaultStorageUsage() {
  const supabase = await createSupabaseServerClient();
  const [usageRes, ent] = await Promise.all([
    supabase.rpc('user_storage_usage'),
    getEntitlements(),
  ]);

  if (usageRes.error) throw usageRes.error;
  const usedBytes = Number(usageRes.data?.[0]?.used_bytes ?? 0);
  const readyCount = Number(usageRes.data?.[0]?.ready_count ?? 0);
  const quotaBytes = ent.features['vault.storage_bytes']?.limit ?? 250 * 1024 * 1024;
  const maxFileBytes = ent.features['vault.max_file_bytes']?.limit ?? 10 * 1024 * 1024;

  return {
    ...computeStorageQuotaState(usedBytes, quotaBytes),
    readyCount,
    maxFileBytes,
  };
}

export async function listTransactionAttachments(transactionId: string): Promise<DocumentRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data: links, error } = await supabase
    .from('transaction_attachments')
    .select('document_id')
    .eq('transaction_id', transactionId);
  if (error) throw error;
  const ids = (links ?? []).map((l) => l.document_id);
  if (ids.length === 0) return [];

  const { data: docs, error: dErr } = await supabase
    .from('documents')
    .select('*')
    .in('id', ids)
    .eq('status', 'ready')
    .order('created_at', { ascending: false });
  if (dErr) throw dErr;
  return docs ?? [];
}

export async function listProjectAttachments(projectId: string): Promise<DocumentRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data: links, error } = await supabase
    .from('project_attachments')
    .select('document_id')
    .eq('project_id', projectId);
  if (error) throw error;
  const ids = (links ?? []).map((l) => l.document_id);
  if (ids.length === 0) return [];

  const { data: docs, error: dErr } = await supabase
    .from('documents')
    .select('*')
    .in('id', ids)
    .eq('status', 'ready')
    .order('created_at', { ascending: false });
  if (dErr) throw dErr;
  return docs ?? [];
}

export async function listExportJobs(): Promise<ExportJobRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('export_jobs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw error;
  return data ?? [];
}
