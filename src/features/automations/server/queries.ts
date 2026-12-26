import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { can } from '@/lib/entitlements';
import type { Database } from '@/types/database';

export type AutomationRuleRow = Database['public']['Tables']['automation_rules']['Row'];
export type AutomationRunRow = Database['public']['Tables']['automation_runs']['Row'];

export async function getAutomationsWorkspaceData() {
  const supabase = await createSupabaseServerClient();
  const [hasAccess, rulesRes, runsRes] = await Promise.all([
    can('automations'),
    supabase
      .from('automation_rules')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('automation_runs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(40),
  ]);

  return {
    hasAccess,
    rules: (rulesRes.data ?? []) as AutomationRuleRow[],
    runs: (runsRes.data ?? []) as AutomationRunRow[],
  };
}
