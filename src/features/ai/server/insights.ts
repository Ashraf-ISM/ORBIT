import 'server-only';
import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { can } from '@/lib/entitlements';
import { enforceRateLimit } from '@/lib/rate-limit';
import { OrbitError } from '@/lib/errors';
import { todayLocal } from '@/lib/dates';
import { getAiProvider, isAiProviderConfigured } from '@/lib/ai/provider';
import { AI_PROMPT_VERSION, INSIGHT_REVIEW_SYSTEM_PROMPT } from '@/lib/ai/prompts';
import { getGrantedAiScopes } from '@/features/ai/domain/scopes';
import { sanitizeAiMarkdown } from '@/features/ai/domain/safety';
import { addDaysYmd } from '@/features/growth/domain/habits';
import { getFinancePeriodSummary, listBudgetsWithStatus } from '@/features/finance/server/queries';
import { getPlannerSummaryCounts } from '@/features/planner/server/queries';
import { getGrowthAnalytics } from '@/features/growth/server/queries';
import { getCareerOverview } from '@/features/career/server/queries';
import type { WorkspaceContext } from '@/lib/auth/session';
import type { AiInsightPeriod, Database } from '@/types/database';

export type AiInsightRow = Database['public']['Tables']['ai_insights']['Row'];

function computePeriodBounds(today: string, period: AiInsightPeriod): { from: string; to: string; periodStart: string } {
  if (period === 'month') {
    const start = `${today.slice(0, 7)}-01`;
    return { from: start, to: today, periodStart: start };
  }
  const from = addDaysYmd(today, -6);
  return { from, to: today, periodStart: from };
}

export async function generateAiInsightService(params: {
  ctx: WorkspaceContext;
  period: AiInsightPeriod;
}): Promise<AiInsightRow> {
  const { ctx, period } = params;
  if (!ctx.settings.ai_consented_at) {
    throw new OrbitError('CONSENT_REQUIRED', 'Grant ORBIT AI consent first before generating an AI review.');
  }

  const featureKey = period === 'month' ? 'ai.monthly_report' : 'ai.weekly_review';
  const allowed = await can(featureKey);
  if (!allowed) {
    throw new OrbitError(
      'PLAN_REQUIRED',
      period === 'month'
        ? 'AI Monthly Reports require the Pro plan.'
        : 'AI Weekly Reviews require the Plus or Pro plan.',
    );
  }

  if (!isAiProviderConfigured()) {
    throw new OrbitError(
      'AI_UNAVAILABLE',
      'ORBIT AI provider is not configured yet. Add GEMINI_API_KEY or OPENAI_API_KEY to .env.local to generate AI reviews.',
    );
  }

  await enforceRateLimit({ key: `ai:insight:${ctx.user.id}`, windowSec: 3600, max: 5 });

  const tz = ctx.profile.timezone || 'Asia/Kolkata';
  const today = todayLocal(tz);
  const { from, to, periodStart } = computePeriodBounds(today, period);
  const grantedScopes = getGrantedAiScopes(ctx.settings);

  // Gather compact aggregate metrics strictly from granted scopes (no raw notes/journal)
  const aggregates: Record<string, unknown> = {
    period,
    from,
    to,
    timezone: tz,
    defaultCurrency: ctx.profile.default_currency,
  };
  const usedScopes: string[] = [];

  if (grantedScopes.includes('finance')) {
    const [summary, budgets] = await Promise.all([
      getFinancePeriodSummary(from, to),
      listBudgetsWithStatus(),
    ]);
    aggregates.finance = {
      periodSummaryByCurrency: summary,
      activeBudgets: budgets.slice(0, 5).map((b) => ({
        name: b.name,
        currency: b.currency,
        totalSpent: b.totalSpent,
        totalLimit: b.totalLimit,
        utilizationPct: b.overallUtilizationPct,
      })),
    };
    usedScopes.push('finance');
  }

  if (grantedScopes.includes('planner')) {
    aggregates.planner = await getPlannerSummaryCounts(today);
    usedScopes.push('planner');
  }

  if (grantedScopes.includes('growth')) {
    const g = await getGrowthAnalytics(today, ctx.profile.week_start);
    aggregates.growth = {
      activeHabitsCount: g.habits.length,
      averageConsistencyPct30d: g.averageConsistencyPct,
      checkinsLast7Days: g.checkinsLast7Days,
      longestActiveStreak: g.longestActiveStreak,
      activeGoalsCount: g.activeGoalsCount,
      completedGoalsCount: g.completedGoalsCount,
    };
    usedScopes.push('growth');
  }

  if (grantedScopes.includes('career')) {
    const c = await getCareerOverview(today);
    aggregates.career = {
      skillsCount: c.skillsCount,
      practiceMinutes30d: c.practiceMinutes30d,
      activeProjectsCount: c.activeProjects.length,
      activeInterviewsCount: c.activeInterviewsCount,
      expiringCertsCount: c.expiringCerts.length,
    };
    usedScopes.push('career');
  }

  if (usedScopes.length === 0) {
    throw new OrbitError(
      'VALIDATION',
      'Enable at least one data scope (Finance, Planner, Growth, or Career) to generate an AI review.',
    );
  }

  const startedAt = Date.now();
  const provider = getAiProvider();
  const res = await provider.complete({
    purpose: 'summarize',
    maxOutputTokens: 1200,
    messages: [
      { role: 'system', content: INSIGHT_REVIEW_SYSTEM_PROMPT },
      {
        role: 'user',
        content: `Generate a ${period}ly personal review from these verified ORBIT aggregates:\n\n${JSON.stringify(aggregates, null, 2)}`,
      },
    ],
  });

  const contentMd = sanitizeAiMarkdown(res.content.trim());
  const supabase = await createSupabaseServerClient();

  const { data: saved, error } = await supabase
    .from('ai_insights')
    .upsert(
      {
        user_id: ctx.user.id,
        period,
        period_start: periodStart,
        content_md: contentMd,
        model: res.model,
        data_scopes: usedScopes,
      },
      { onConflict: 'user_id,period,period_start' },
    )
    .select('*')
    .single();

  if (error || !saved) throw error ?? new OrbitError('INTERNAL', 'Could not save AI insight.');

  await supabase.from('ai_usage_logs').insert({
    user_id: ctx.user.id,
    feature_key: featureKey,
    model: res.model,
    prompt_version: AI_PROMPT_VERSION,
    input_tokens: res.inputTokens,
    output_tokens: res.outputTokens,
    tool_calls_count: 0,
    latency_ms: Date.now() - startedAt,
    status: 'ok',
  });

  revalidatePath('/ai');
  revalidatePath('/dashboard');
  return saved;
}
