import 'server-only';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { OrbitError } from '@/lib/errors';
import { hashUserIdForLog, hmacUserIdForErasure, logger } from '@/lib/logger';
import { cleanupUserStorageBuckets } from '@/features/vault/server/storage';

/**
 * Privileged account deletion service (AUTH-07, ADR-04).
 * 1) Re-verifies password via live Supabase Auth signInWithPassword
 * 2) Stamps anonymized_user_hash on non-cascading billing rows & records private.account_deletions
 * 3) Deletes user via auth.admin.deleteUser() (cascades personal tables, nulls billing user_id)
 * 4) Clears BFF session cookies
 */
export async function executeAccountDeletion(input: {
  userId: string;
  email: string;
  password: string;
}): Promise<void> {
  const supabase = await createSupabaseServerClient();

  // Re-verify live password before destructive erasure
  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });

  if (reauthError) {
    throw new OrbitError('FORBIDDEN', 'Incorrect password. Account deletion was cancelled.');
  }

  const admin = createSupabaseAdminClient();
  const userHash = hmacUserIdForErasure(input.userId);

  // ADR-04: Anonymize non-cascading billing records before deleting auth.users
  const { error: anonError } = await admin.rpc('internal_anonymize_user_billing', {
    p_user_id: input.userId,
    p_user_hash: userHash,
    p_reason_code: 'user_requested',
  });

  if (anonError) {
    throw new OrbitError('INTERNAL', 'Could not finalize billing record separation. Please try again.');
  }

  // Delete user-owned storage objects across vault, avatars, and exports before auth erasure (AUTH-07)
  await cleanupUserStorageBuckets(input.userId);

  // Delete auth user (cascades profiles -> user_settings, usage_records, audit_logs; sets payments.user_id = NULL)
  const { error: deleteError } = await admin.auth.admin.deleteUser(input.userId);
  if (deleteError) {
    throw new OrbitError('INTERNAL', 'Account deletion failed. Please try again or contact support.');
  }

  await supabase.auth.signOut();

  logger.info({
    action: 'account.deleted',
    userHash: hashUserIdForLog(input.userId),
    outcome: 'ok',
  });
}
