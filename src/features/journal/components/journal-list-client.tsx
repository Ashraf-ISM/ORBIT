'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  FileArchive,
  Lock,
  NotebookPen,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/shared/empty-state';
import { MOOD_LABEL_MAP, MOOD_OPTIONS } from '@/features/journal/domain/journal';
import {
  createJournalEntryAction,
  toggleJournalFavoriteAction,
} from '@/features/journal/server/actions';
import type { JournalEntryRow } from '@/features/journal/server/queries';
import type { MoodLevel } from '@/types/database';
import { cn } from '@/lib/utils/cn';

function makePlainExcerpt(md: string): string {
  const clean = md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~>#-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Empty entry — click to start writing.';
  return clean.length > 180 ? `${clean.slice(0, 180)}…` : clean;
}

export function JournalListClient({
  entries,
  todayLocal,
  aiAccessJournal,
  includeJournalInSearch,
  hideJournalPreviews,
  initialQuery,
  initialMood,
  initialFavoriteOnly,
}: {
  entries: JournalEntryRow[];
  todayLocal: string;
  aiAccessJournal: boolean;
  includeJournalInSearch: boolean;
  hideJournalPreviews: boolean;
  initialQuery: string;
  initialMood: string;
  initialFavoriteOnly: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState(initialQuery);
  const [mood, setMood] = React.useState(initialMood);
  const [favoriteOnly, setFavoriteOnly] = React.useState(initialFavoriteOnly);
  const [creating, setCreating] = React.useState(false);

  const applyFilters = (next: { q?: string; mood?: string; favorite?: boolean }) => {
    const params = new URLSearchParams();
    const qVal = (next.q ?? query).trim();
    const mVal = next.mood ?? mood;
    const fVal = next.favorite ?? favoriteOnly;
    if (qVal) params.set('q', qVal);
    if (mVal) params.set('mood', mVal);
    if (fVal) params.set('favorite', '1');
    const qs = params.toString();
    router.push(qs ? `/journal?${qs}` : '/journal');
  };

  const handleWriteToday = async () => {
    setCreating(true);
    const res = await createJournalEntryAction({
      entryDate: todayLocal,
      title: '',
      contentMd: '',
      mood: null,
      tags: [],
    });
    setCreating(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    router.push(`/journal/${res.data.id}`);
  };

  const handleToggleFavorite = async (entry: JournalEntryRow) => {
    const res = await toggleJournalFavoriteAction({
      id: entry.id,
      isFavorite: !entry.is_favorite,
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border bg-surface-sunken/60 px-4 py-3 text-xs text-text-secondary">
        <div className="flex flex-wrap items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-text-tertiary" aria-hidden="true" />
          <span>
            <strong className="font-medium text-text-primary">Private by default:</strong>{' '}
            AI access is{' '}
            <strong className="font-medium text-text-primary">
              {aiAccessJournal ? 'enabled (opt-in)' : 'off'}
            </strong>
            {' · '}Global search is{' '}
            <strong className="font-medium text-text-primary">
              {includeJournalInSearch ? 'enabled (opt-in)' : 'off'}
            </strong>
            {hideJournalPreviews ? ' · List previews hidden' : ''}
          </span>
        </div>
        <Link href="/settings/privacy" className="font-medium text-primary hover:underline">
          Privacy & AI settings
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={handleWriteToday} disabled={creating}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {creating ? 'Opening…' : `Write entry (${todayLocal})`}
          </Button>
          <a
            href="/api/journal/export?format=json"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </a>
          <a
            href="/api/journal/export?format=md-zip"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
            Export Markdown ZIP
          </a>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyFilters({});
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-tertiary"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search journal…"
              aria-label="Search journal entries"
              className="h-9 w-48 pl-8 text-sm"
            />
          </div>
          <Select
            aria-label="Filter by mood"
            value={mood}
            onChange={(e) => {
              const nextMood = e.target.value;
              setMood(nextMood);
              applyFilters({ mood: nextMood });
            }}
            className="h-9 w-36 text-sm"
          >
            <option value="">All moods</option>
            {MOOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
          <Button
            type="button"
            variant={favoriteOnly ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => {
              const nextFav = !favoriteOnly;
              setFavoriteOnly(nextFav);
              applyFilters({ favorite: nextFav });
            }}
            aria-pressed={favoriteOnly}
          >
            <Star className={cn('h-3.5 w-3.5', favoriteOnly && 'fill-current')} aria-hidden="true" />
            Favorites
          </Button>
          <Button type="submit" variant="ghost" size="sm">
            Filter
          </Button>
        </form>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={<NotebookPen className="h-6 w-6" />}
          title={
            initialQuery || initialMood || initialFavoriteOnly
              ? 'No journal entries match these filters'
              : 'Your private journal is quiet'
          }
          description={
            initialQuery || initialMood || initialFavoriteOnly
              ? 'Try clearing your search, mood, or favorites filter.'
              : 'Capture daily reflections, notes, and optional mood tags in Markdown. Everything here stays private and excluded from AI unless you explicitly opt in.'
          }
          action={
            initialQuery || initialMood || initialFavoriteOnly ? (
              <Link href="/journal" className={buttonVariants({ variant: 'secondary' })}>
                Clear filters
              </Link>
            ) : (
              <Button type="button" onClick={handleWriteToday} disabled={creating}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Write today&apos;s entry
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const moodValue = entry.mood as MoodLevel | null;
            return (
              <Card key={entry.id} className="transition-colors hover:border-border-strong">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/journal/${entry.id}`} className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-text-secondary tabular-nums">
                          {entry.entry_date}
                        </span>
                        {moodValue ? (
                          <Badge variant="default">{MOOD_LABEL_MAP[moodValue]}</Badge>
                        ) : null}
                        {entry.tags.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-surface-sunken px-2 py-0.5 text-[11px] text-text-secondary"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                      <h3 className="text-base font-semibold text-text-primary">
                        {entry.title.trim() || `Entry for ${entry.entry_date}`}
                      </h3>
                      <p className="text-sm text-text-secondary">
                        {hideJournalPreviews
                          ? 'Preview hidden by your privacy settings — open entry to read.'
                          : makePlainExcerpt(entry.content_md)}
                      </p>
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(entry)}
                      aria-label={
                        entry.is_favorite ? 'Remove entry from favorites' : 'Favorite this entry'
                      }
                      className="rounded-full p-2 text-text-tertiary transition-colors hover:bg-surface-sunken hover:text-warning"
                    >
                      <Star
                        className={cn(
                          'h-4 w-4',
                          entry.is_favorite && 'fill-warning text-warning',
                        )}
                      />
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
