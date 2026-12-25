import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PrivacyForm } from '@/features/settings/components/privacy-form';
import { requireWorkspaceContext } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Privacy & AI Settings',
};

export default async function SettingsPrivacyPage() {
  const ctx = await requireWorkspaceContext();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Privacy &amp; AI Access Controls</CardTitle>
        <CardDescription>
          Every change is recorded in your personal audit log. Journal access is strictly off by
          default.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PrivacyForm
          initial={{
            aiAccessFinance: ctx.settings.ai_access_finance,
            aiAccessPlanner: ctx.settings.ai_access_planner,
            aiAccessGrowth: ctx.settings.ai_access_growth,
            aiAccessCareer: ctx.settings.ai_access_career,
            aiAccessNotes: ctx.settings.ai_access_notes,
            aiAccessDocuments: ctx.settings.ai_access_documents,
            aiAccessJournal: ctx.settings.ai_access_journal,
            aiHistoryEnabled: ctx.settings.ai_history_enabled,
            analyticsConsent: ctx.settings.analytics_consent,
            hideJournalPreviews: ctx.settings.hide_journal_previews,
            includeJournalInSearch: ctx.settings.include_journal_in_search,
          }}
        />
      </CardContent>
    </Card>
  );
}
