'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Plus, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  buildJournalCalendarMonth,
  MOOD_LABEL_MAP,
} from '@/features/journal/domain/journal';
import { createJournalEntryAction } from '@/features/journal/server/actions';
import type { JournalEntryRow } from '@/features/journal/server/queries';
import type { MoodLevel } from '@/types/database';
import { cn } from '@/lib/utils/cn';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function shiftMonth(year: number, month1Based: number, delta: number): string {
  const dt = new Date(Date.UTC(year, month1Based - 1 + delta, 1));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function JournalCalendarClient({
  year,
  month1Based,
  todayLocal,
  counts,
  entries,
  hideJournalPreviews,
}: {
  year: number;
  month1Based: number;
  todayLocal: string;
  counts: Record<string, number>;
  entries: JournalEntryRow[];
  hideJournalPreviews: boolean;
}) {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = React.useState<string | null>(
    todayLocal.startsWith(`${year}-${String(month1Based).padStart(2, '0')}`) ? todayLocal : null,
  );
  const [creating, setCreating] = React.useState(false);

  const cells = buildJournalCalendarMonth(
    year,
    month1Based,
    new Map(Object.entries(counts)),
  );

  const visibleEntries = selectedDate
    ? entries.filter((e) => e.entry_date === selectedDate)
    : entries;

  const handleCreateForDate = async (targetDate: string) => {
    setCreating(true);
    const res = await createJournalEntryAction({
      entryDate: targetDate,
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

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>
              {MONTH_NAMES[month1Based - 1]} {year}
            </CardTitle>
            <CardDescription>
              {entries.length} {entries.length === 1 ? 'entry' : 'entries'} this month. Select a
              date to filter or add a new entry.
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                router.push(`/journal/calendar?month=${shiftMonth(year, month1Based, -1)}`)
              }
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => router.push('/journal/calendar')}
            >
              Today
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                router.push(`/journal/calendar?month=${shiftMonth(year, month1Based, 1)}`)
              }
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-text-secondary">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1.5">
                {day}
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = selectedDate === cell.date;
              const isToday = cell.date === todayLocal;
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => setSelectedDate(isSelected ? null : cell.date)}
                  className={cn(
                    'flex min-h-[64px] flex-col items-start justify-between rounded-[10px] border p-2 text-left transition-colors',
                    cell.inMonth
                      ? 'border-border bg-surface hover:bg-surface-sunken'
                      : 'border-transparent bg-surface-sunken/40 text-text-tertiary',
                    isSelected && 'border-primary ring-1 ring-primary',
                    isToday && !isSelected && 'border-primary/50',
                  )}
                >
                  <span
                    className={cn(
                      'text-xs font-medium tabular-nums',
                      isToday ? 'text-primary font-semibold' : 'text-text-primary',
                      !cell.inMonth && 'text-text-tertiary',
                    )}
                  >
                    {cell.day}
                  </span>
                  {cell.entryCount > 0 ? (
                    <span className="rounded-full bg-primary-soft px-1.5 py-0.5 text-[10px] font-semibold text-primary tabular-nums">
                      {cell.entryCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">
              {selectedDate ? `Entries on ${selectedDate}` : 'Month entries'}
            </CardTitle>
            {selectedDate ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedDate(null)}
              >
                Show all
              </Button>
            ) : null}
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleCreateForDate(selectedDate ?? todayLocal)}
            disabled={creating}
            className="w-full"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {creating ? 'Opening…' : `Write entry for ${selectedDate ?? todayLocal}`}
          </Button>
        </CardHeader>
        <CardContent>
          {visibleEntries.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-border p-4 text-sm text-text-secondary">
              {selectedDate
                ? `No entries recorded for ${selectedDate}.`
                : 'No entries recorded this month yet.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {visibleEntries.map((entry) => {
                const moodValue = entry.mood as MoodLevel | null;
                return (
                  <Link
                    key={entry.id}
                    href={`/journal/${entry.id}`}
                    className="block rounded-[10px] border border-border p-3 transition-colors hover:bg-surface-sunken"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-text-secondary tabular-nums">
                        {entry.entry_date}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {moodValue ? (
                          <Badge variant="default">{MOOD_LABEL_MAP[moodValue]}</Badge>
                        ) : null}
                        {entry.is_favorite ? (
                          <Star className="h-3.5 w-3.5 fill-warning text-warning" />
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-1 text-sm font-medium text-text-primary">
                      {entry.title.trim() || `Entry for ${entry.entry_date}`}
                    </p>
                    {!hideJournalPreviews && entry.content_md.trim() ? (
                      <p className="mt-1 line-clamp-2 text-xs text-text-secondary">
                        {entry.content_md.slice(0, 120)}
                      </p>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
