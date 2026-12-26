import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * Authenticated polling endpoint used after Razorpay Checkout closes so the UI
 * detects when the verified server webhook activates the subscription (§4).
 */
export async function GET() {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    return NextResponse.json(
      { error: { code: 'UNAUTHENTICATED', message: 'Please sign in to continue.' } },
      { status: 401 },
    );
  }

  const supabase = await createSupabaseServerClient();
  const [entitlements, subRes] = await Promise.all([
    getEntitlements(),
    supabase
      .from('subscriptions')
      .select('id, plan_id, status, authenticated_at, current_period_end, cancel_at_period_end')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return NextResponse.json({
    ok: true,
    planId: entitlements.planId,
    entitlementStatus: entitlements.status,
    latestSubscription: subRes.data ?? null,
  });
}
