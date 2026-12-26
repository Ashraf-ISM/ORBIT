import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';

export type UserFeedbackRow = Database['public']['Tables']['user_feedback']['Row'];

export async function listUserFeedback(): Promise<UserFeedbackRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('user_feedback')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  return (data ?? []) as UserFeedbackRow[];
}
