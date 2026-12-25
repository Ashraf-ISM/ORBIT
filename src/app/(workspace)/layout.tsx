import { AppShell } from '@/components/layout/app-shell';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';

const PLAN_LABELS: Record<string, string> = {
  free: 'Free',
  plus: 'Plus',
  pro: 'Pro',
};

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireWorkspaceContext();
  let planName = 'Free';
  try {
    const ent = await getEntitlements();
    planName = PLAN_LABELS[ent.planId] ?? 'Free';
  } catch {
    planName = 'Free';
  }

  return (
    <AppShell
      user={{
        displayName: ctx.profile.display_name,
        email: ctx.user.email,
        planName,
      }}
    >
      {children}
    </AppShell>
  );
}
