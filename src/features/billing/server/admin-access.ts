import 'server-only';
import { OrbitError } from '@/lib/errors';
import { isAdminEmail } from '@/features/billing/domain/admin-grants';

/**
 * Checks whether the given email belongs to a configured ORBIT owner admin.
 * Reads server-only `ORBIT_ADMIN_EMAILS` (fail-closed when empty/unset).
 */
export function isCurrentUserAdmin(email: string | null | undefined): boolean {
  return isAdminEmail(email, process.env.ORBIT_ADMIN_EMAILS);
}

/**
 * Throws `FORBIDDEN` if the given email is not a configured owner admin.
 */
export function assertOwnerAdmin(email: string | null | undefined): void {
  if (!isCurrentUserAdmin(email)) {
    throw new OrbitError('FORBIDDEN', 'Owner administrator access is required.');
  }
}

/**
 * Returns true when `SUPABASE_SECRET_KEY` is configured for privileged admin lookups.
 */
export function isAdminClientConfigured(): boolean {
  const key = process.env.SUPABASE_SECRET_KEY?.trim() ?? '';
  return key.length > 0 && !key.includes('REPLACE_ME');
}

