'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Download,
  FileArchive,
  Flame,
  Lock,
  NotebookPen,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

function buildMiniMonthCalendar(todayYmd: string, entryDateSet: Set<string>) {
  const [yStr, mStr] = todayYmd.split('-');
  const year = Number(yStr ?? 2026);
  const month = Number(mStr ?? 1);
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leadEmpty = firstOfMonth.getUTCDay(); // Sun=0..Sat=6
  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(firstOfMonth);

  const cells: Array<{
    key: string;
    day: number | null;
    ymd: string | null;
    hasEntry: boolean;
    isToday: boolean;
  }> = [];

  for (let i = 0; i < leadEmpty; i += 1) {
    cells.push({ key: `empty-${i}`, day: null, ymd: null, hasEntry: false, isToday: false });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const ymd = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({
      key: ymd,
      day: d,
      ymd,
      hasEntry: entryDateSet.has(ymd),
      isToday: ymd === todayYmd,
    });
  }
  return { monthLabel, cells };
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

  const entryByDate = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) {
      if (!map.has(e.entry_date)) map.set(e.entry_date, e.id);
    }
    return map;
  }, [entries]);

  const entryDateSet = React.useMemo(() => new Set(entryByDate.keys()), [entryByDate]);
  const miniCal = React.useMemo(
    () => buildMiniMonthCalendar(todayLocal, entryDateSet),
    [todayLocal, entryDateSet],
  );

  const currentMonthPrefix = todayLocal.slice(0, 7);
  const entriesThisMonth = entries.filter((e) => e.entry_date.startsWith(currentMonthPrefix)).length;
  const favoriteCount = entries.filter((e) => e.is_favorite).length;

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
      {/* Privacy Banner */}
      <div className="orbit-glass-subtle flex flex-wrap items-center justify-between gap-3 rounded-[16px] px-4 py-3 text-xs text-text-secondary">
        <div className="flex flex-wrap items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-text-primary">Private by default:</strong> AI
            access is{' '}
            <strong className="font-semibold text-text-primary">
              {aiAccessJournal ? 'enabled (opt-in)' : 'off'}
            </strong>
            {' · '}Global search is{' '}
            <strong className="font-semibold text-text-primary">
              {includeJournalInSearch ? 'enabled (opt-in)' : 'off'}
            </strong>
            {hideJournalPreviews ? ' · List previews hidden' : ''}
          </span>
        </div>
        <Link href="/settings/privacy" className="font-medium text-primary hover:underline">
          Privacy &amp; AI settings →
        </Link>
      </div>

      {/* Reference Image 3 Panel 7 Split Layout: Mini Calendar + Stats on Left, Entries on Right */}
      <div className="grid gap-6 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-[0.9375rem]">
                  <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
                  {miniCal.monthLabel}
                </CardTitle>
                <Link
                  href="/journal/calendar"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Full calendar →
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-1 text-center text-[0.6875rem] font-medium text-text-tertiary">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                  <span key={`${d}-${i}`} className="py-1">
                    {d}
                  </span>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1 text-center">
                {miniCal.cells.map((cell) => {
                  if (!cell.day || !cell.ymd) {
                    return <span key={cell.key} className="h-8" aria-hidden="true" />;
                  }
                  const entryId = entryByDate.get(cell.ymd);
                  const cls = cn(
                    'flex h-8 w-full flex-col items-center justify-center rounded-[9px] text-xs font-medium tabular-nums transition-all',
                    cell.isToday
                      ? 'orbit-nav-active font-bold text-primary dark:text-white'
                      : cell.hasEntry
                        ? 'border border-indigo-400/35 bg-indigo-500/15 font-semibold text-primary dark:text-indigo-200'
                        : 'text-text-secondary hover:bg-[var(--glass-bg-subtle)]',
                  );
                  return entryId ? (
                    <Link
                      key={cell.key}
                      href={`/journal/${entryId}`}
                      aria-label={`Open journal entry for ${cell.ymd}`}
                      className={cls}
                    >
                      {cell.day}
                    </Link>
                  ) : (
                    <span key={cell.key} className={cls}>
                      {cell.day}
                    </span>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card className="orbit-glass-kpi-violet">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-[0.9375rem]">
                <Flame className="h-4 w-4 text-amber-500 dark:text-amber-300" aria-hidden="true" />
                Statistics
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Visible Entries</span>
                <span className="font-bold tabular-nums text-text-primary">{entries.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">This Month</span>
                <span className="font-bold tabular-nums text-text-primary">{entriesThisMonth}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Favorites</span>
                <span className="font-bold tabular-nums text-text-primary">{favoriteCount}</span>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2">
            <a
              href="/api/journal/export?format=json"
              className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'flex-1' })}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export JSON
            </a>
            <a
              href="/api/journal/export?format=md-zip"
              className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'flex-1' })}
            >
              <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
              Markdown ZIP
            </a>
          </div>
        </aside>

        {/* Right Column: Composer CTA + Filters + Entries Feed */}
        <div className="space-y-4 lg:col-span-8">
          <div className="orbit-glass flex flex-wrap items-center justify-between gap-3 rounded-[16px] p-3">
            <Button type="button" onClick={handleWriteToday} disabled={creating}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {creating ? 'Opening…' : `New Entry (${todayLocal})`}
            </Button>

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
                  className="min-h-9 h-9 w-44 pl-8 text-sm"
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
                className="min-h-9 h-9 w-36 text-sm"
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
                <Star
                  className={cn('h-3.5 w-3.5', favoriteOnly && 'fill-current')}
                  aria-hidden="true"
                />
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
                  <Card key={entry.id} className="orbit-glass-hover">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <Link href={`/journal/${entry.id}`} className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="primary" className="tabular-nums">
                              {entry.entry_date}
                            </Badge>
                            {moodValue ? (
                              <Badge variant="ai">{MOOD_LABEL_MAP[moodValue]}</Badge>
                            ) : null}
                            {entry.tags.slice(0, 4).map((tag) => (
                              <Badge key={tag} variant="default">
                                #{tag}
                              </Badge>
                            ))}
                          </div>
                          <h3 className="text-[1.0625rem] font-semibold text-text-primary transition-colors hover:text-primary">
                            {entry.title.trim() || `Entry for ${entry.entry_date}`}
                          </h3>
                          <p className="text-sm leading-relaxed text-text-secondary">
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
                          className="orbit-glass-pill cursor-pointer rounded-full p-2 text-text-tertiary transition-colors hover:text-amber-500"
                        >
                          <Star
                            className={cn(
                              'h-4 w-4',
                              entry.is_favorite && 'fill-amber-400 text-amber-400',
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
      </div>
    </div>
  );
}
