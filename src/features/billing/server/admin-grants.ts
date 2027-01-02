import 'server-only';
import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { mapDatabaseError, OrbitError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import {
  computeGrantPeriodEnd,
  evaluateManualGrantTarget,
  extractManualGrantMetadata,
  isManualGrantExpired,
  type GrantDuration,
  type GrantPlanId,
} from '@/features/billing/domain/admin-grants';
import { assertOwnerAdmin, isAdminClientConfigured } from '@/features/billing/server/admin-access';
import type { Json, PlanId, SubscriptionStatus } from '@/types/database';

export interface ManualGrantRecord {
  id: string;
  userId: string | null;
  email: string;
  displayName: string;
  planId: PlanId;
  status: SubscriptionStatus;
  effectiveStatus: 'active' | 'expired' | 'revoked';
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  duration: GrantDuration | null;
  grantedByEmail: string | null;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ResolvedAuthUser {
  id: string;
  email: string;
}

async function findAuthUserByEmail(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  email: string,
): Promise<ResolvedAuthUser | null> {
  const target = email.trim().toLowerCase();
  const perPage = 200;

  for (let page = 1; page <= 25; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new OrbitError('INTERNAL', 'Unable to query user directory right now.');
    }
    const users = data?.users ?? [];
    const match = users.find((u) => (u.email ?? '').trim().toLowerCase() === target);
    if (match) {
      return { id: match.id, email: match.email ?? target };
    }
    if (users.length < perPage) {
      break;
    }
  }

  return null;
}

export async function listManualPlanGrants(adminEmail: string): Promise<{
  adminClientReady: boolean;
  grants: ManualGrantRecord[];
}> {
  assertOwnerAdmin(adminEmail);

  if (!isAdminClientConfigured()) {
    return { adminClientReady: false, grants: [] };
  }

  const admin = createSupabaseAdminClient();
  const { data: rows, error } = await admin
    .from('subscriptions')
    .select(
      'id, user_id, plan_id, status, provider, current_period_start, current_period_end, metadata, created_at, updated_at',
    )
    .eq('provider', 'manual')
    .order('updated_at', { ascending: false })
    .limit(100);

  if (error) {
    throw mapDatabaseError(error);
  }

  const subRows = rows ?? [];
  const uniqueUserIds = Array.from(
    new Set(subRows.map((r) => r.user_id).filter((id): id is string => Boolean(id))),
  );

  const profileNameMap = new Map<string, string>();
  const emailMap = new Map<string, string>();

  if (uniqueUserIds.length > 0) {
    const [profilesRes, authLookups] = await Promise.all([
      admin.from('profiles').select('id, display_name').in('id', uniqueUserIds),
      Promise.all(
        uniqueUserIds.map(async (uid) => {
          try {
            const { data } = await admin.auth.admin.getUserById(uid);
            return { uid, email: data?.user?.email ?? null };
          } catch {
            return { uid, email: null };
          }
        }),
      ),
    ]);

    for (const p of profilesRes.data ?? []) {
      profileNameMap.set(p.id, p.display_name);
    }
    for (const item of authLookups) {
      if (item.email) {
        emailMap.set(item.uid, item.email);
      }
    }
  }

  const now = new Date();
  const grants: ManualGrantRecord[] = subRows.map((row) => {
    const meta = extractManualGrantMetadata(row.metadata);
    const expiredByDate = isManualGrantExpired(
      {
        provider: row.provider,
        status: row.status,
        currentPeriodEnd: row.current_period_end,
      },
      now,
    );

    const effectiveStatus: ManualGrantRecord['effectiveStatus'] =
      row.status === 'cancelled'
        ? 'revoked'
        : row.status === 'expired' || expiredByDate
          ? 'expired'
          : 'active';

    const resolvedEmail =
      (row.user_id ? emailMap.get(row.user_id) : null) ??
      meta.recipientEmail ??
      'Deleted account';

    const resolvedName =
      (row.user_id ? profileNameMap.get(row.user_id) : null) ??
      (resolvedEmail.includes('@') ? resolvedEmail.split('@')[0] ?? 'User' : 'User');

    return {
      id: row.id,
      userId: row.user_id,
      email: resolvedEmail,
      displayName: resolvedName,
      planId: row.plan_id,
      status: row.status,
      effectiveStatus,
      currentPeriodStart: row.current_period_start,
      currentPeriodEnd: row.current_period_end,
      duration: meta.duration,
      grantedByEmail: meta.grantedByEmail,
      reason: meta.reason,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });

  return { adminClientReady: true, grants };
}

export async function grantComplimentaryPlanService(params: {
  adminEmail: string;
  email: string;
  planId: GrantPlanId;
  duration: GrantDuration;
  note: string;
}): Promise<{
  subscriptionId: string;
  targetEmail: string;
  planId: GrantPlanId;
  currentPeriodEnd: string | null;
  mode: 'created' | 'updated';
}> {
  assertOwnerAdmin(params.adminEmail);

  if (!isAdminClientConfigured()) {
    throw new OrbitError(
      'CONFIG_ERROR',
      'SUPABASE_SECRET_KEY is not configured on this server. Add it to .env.local or your deployment settings first.',
    );
  }

  const admin = createSupabaseAdminClient();
  const targetUser = await findAuthUserByEmail(admin, params.email);
  if (!targetUser) {
    throw new OrbitError(
      'NOT_FOUND',
      'No ORBIT account was found for that email. Ask the user to sign up first, then grant access.',
      { email: ['No registered ORBIT account found for this email address.'] },
    );
  }

  // Ensure profile exists (subscriptions.user_id references public.profiles)
  const { data: profileRow, error: profErr } = await admin
    .from('profiles')
    .select('id, display_name')
    .eq('id', targetUser.id)
    .maybeSingle();

  if (profErr) throw mapDatabaseError(profErr);
  if (!profileRow) {
    throw new OrbitError(
      'NOT_FOUND',
      'This user account has not completed initial profile setup yet. Ask them to sign in once first.',
    );
  }

  const { data: userSubs, error: subErr } = await admin
    .from('subscriptions')
    .select('id, plan_id, status, provider, current_period_end, created_at')
    .eq('user_id', targetUser.id)
    .order('created_at', { ascending: false })
    .limit(10);

  if (subErr) throw mapDatabaseError(subErr);

  const subs = userSubs ?? [];
  const latestSubId = subs[0]?.id ?? null;
  const activeSubRow =
    subs.find((s) => ['pending', 'trialing', 'active', 'past_due'].includes(s.status)) ?? null;

  const now = new Date();
  const decision = evaluateManualGrantTarget({
    activeSub: activeSubRow
      ? {
          id: activeSubRow.id,
          planId: activeSubRow.plan_id,
          status: activeSubRow.status,
          provider: activeSubRow.provider,
          currentPeriodEnd: activeSubRow.current_period_end,
        }
      : null,
    latestSubId,
    now,
  });

  if (decision.action === 'block_paid_conflict') {
    throw new OrbitError('CONFLICT', decision.reason);
  }

  const nowIso = now.toISOString();
  const periodEndIso = computeGrantPeriodEnd(params.duration, now);
  const metadata: Record<string, Json> = {
    grant_type: 'complimentary',
    granted_by_email: params.adminEmail.trim().toLowerCase(),
    recipient_email: targetUser.email.trim().toLowerCase(),
    duration: params.duration,
    reason: params.note.trim() || null,
    granted_at: nowIso,
  };

  if (decision.action === 'update_manual') {
    const { error: updErr } = await admin
      .from('subscriptions')
      .update({
        plan_id: params.planId,
        status: 'active',
        current_period_start: nowIso,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        cancelled_at: null,
        metadata,
      })
      .eq('id', decision.subscriptionId)
      .eq('provider', 'manual');

    if (updErr) throw mapDatabaseError(updErr);

    logger.info(
      { planId: params.planId, duration: params.duration, mode: 'updated' },
      'billing.admin_manual_grant_applied',
    );

    return {
      subscriptionId: decision.subscriptionId,
      targetEmail: targetUser.email,
      planId: params.planId,
      currentPeriodEnd: periodEndIso,
      mode: 'updated',
    };
  }

  if (decision.action === 'expire_and_insert') {
    const { error: expErr } = await admin
      .from('subscriptions')
      .update({
        status: 'expired',
        cancel_at_period_end: false,
      })
      .eq('id', decision.previousSubscriptionId);

    if (expErr) throw mapDatabaseError(expErr);
  }

  const { data: inserted, error: insErr } = await admin
    .from('subscriptions')
    .insert({
      user_id: targetUser.id,
      plan_id: params.planId,
      status: 'active',
      provider: 'manual',
      provider_subscription_id: `manual_${crypto.randomUUID()}`,
      current_period_start: nowIso,
      current_period_end: periodEndIso,
      cancel_at_period_end: false,
      cancelled_at: null,
      metadata,
    })
    .select('id')
    .single();

  if (insErr || !inserted) {
    throw insErr ? mapDatabaseError(insErr) : new OrbitError('INTERNAL', 'Could not grant plan.');
  }

  logger.info(
    { planId: params.planId, duration: params.duration, mode: 'created' },
    'billing.admin_manual_grant_applied',
  );

  return {
    subscriptionId: inserted.id,
    targetEmail: targetUser.email,
    planId: params.planId,
    currentPeriodEnd: periodEndIso,
    mode: 'created',
  };
}

export async function revokeComplimentaryPlanService(params: {
  adminEmail: string;
  subscriptionId: string;
}): Promise<{ subscriptionId: string }> {
  assertOwnerAdmin(params.adminEmail);

  if (!isAdminClientConfigured()) {
    throw new OrbitError(
      'CONFIG_ERROR',
      'SUPABASE_SECRET_KEY is not configured on this server.',
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: existing, error: fetchErr } = await admin
    .from('subscriptions')
    .select('id, provider, status, metadata')
    .eq('id', params.subscriptionId)
    .maybeSingle();

  if (fetchErr) throw mapDatabaseError(fetchErr);
  if (!existing) {
    throw new OrbitError('NOT_FOUND', 'Complimentary grant record not found.');
  }
  if (existing.provider !== 'manual') {
    throw new OrbitError(
      'CONFLICT',
      'Only complimentary (manual) plan grants can be revoked here. Paid subscriptions must be cancelled through billing.',
    );
  }
  if (!['active', 'trialing'].includes(existing.status)) {
    throw new OrbitError('CONFLICT', 'This complimentary grant is already inactive.');
  }

  const nowIso = new Date().toISOString();
  const existingMeta =
    existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
      ? (existing.metadata as Record<string, Json>)
      : {};

  const { error: updErr } = await admin
    .from('subscriptions')
    .update({
      status: 'cancelled',
      cancel_at_period_end: false,
      cancelled_at: nowIso,
      current_period_end: nowIso,
      metadata: {
        ...existingMeta,
        revoked_by_email: params.adminEmail.trim().toLowerCase(),
        revoked_at: nowIso,
      },
    })
    .eq('id', existing.id)
    .eq('provider', 'manual');

  if (updErr) throw mapDatabaseError(updErr);

  logger.info({ subscriptionId: existing.id }, 'billing.admin_manual_grant_revoked');

  return { subscriptionId: existing.id };
}

