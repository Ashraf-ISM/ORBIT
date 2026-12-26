import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { MOOD_OPTIONS } from '@/features/journal/domain/journal';
import { listJournalEntries } from '@/features/journal/server/queries';
import { JournalListClient } from '@/features/journal/components/journal-list-client';
import type { MoodLevel } from '@/types/database';

export const metadata: Metadata = {
  title: 'Private Journal',
};

const VALID_MOODS = new Set<string>(MOOD_OPTIONS.map((m) => m.value));

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireWorkspaceContext();
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q : '';
  const moodRaw = typeof sp.mood === 'string' ? sp.mood : '';
  const mood = VALID_MOODS.has(moodRaw) ? (moodRaw as MoodLevel) : undefined;
  const favoriteOnly = sp.favorite === '1';

  const today = todayLocal(ctx.profile.timezone);
  const entries = await listJournalEntries({
    q: q || undefined,
    mood,
    favoriteOnly,
  });

  return (
    <JournalListClient
      entries={entries}
      todayLocal={today}
      aiAccessJournal={ctx.settings.ai_access_journal}
      includeJournalInSearch={ctx.settings.include_journal_in_search}
      hideJournalPreviews={ctx.settings.hide_journal_previews}
      initialQuery={q}
      initialMood={mood ?? ''}
      initialFavoriteOnly={favoriteOnly}
    />
  );
}
