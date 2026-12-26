'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, MapPin, Plus, Repeat, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { ExpandedCalendarOccurrence } from '@/features/planner/domain/recurrence';
import type { TaskRow } from '@/features/planner/server/queries';
import { createEventAction, deleteEventAction } from '@/features/planner/server/actions';
import { cn } from '@/lib/utils/cn';

function formatTimeInTz(iso: string | null, tz: string): string {
  if (!iso) return 'All day';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: tz,
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

export function CalendarClient({
  view,
  anchorDate,
  todayLocal,
  timezone,
  days,
  prevDate,
  nextDate,
  events,
  tasks,
}: {
  view: 'month' | 'week' | 'day';
  anchorDate: string;
  todayLocal: string;
  timezone: string;
  days: string[];
  prevDate: string;
  nextDate: string;
  events: ExpandedCalendarOccurrence[];
  tasks: TaskRow[];
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedEvent, setSelectedEvent] = React.useState<ExpandedCalendarOccurrence | null>(null);

  const [title, setTitle] = React.useState('');
  const [location, setLocation] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [allDay, setAllDay] = React.useState(false);
  const [startDate, setStartDate] = React.useState(anchorDate);
  const [endDate, setEndDate] = React.useState(anchorDate);
  const [startTime, setStartTime] = React.useState('09:00');
  const [endTime, setEndTime] = React.useState('10:00');
  const [recFreq, setRecFreq] = React.useState<'' | 'daily' | 'weekly' | 'monthly' | 'yearly'>('');
  const [creating, setCreating] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);

    const payload = allDay
      ? {
          title,
          location,
          description,
          allDay: true,
          startDate,
          endDate: endDate >= startDate ? endDate : startDate,
          timezone,
          recurrence: recFreq ? { freq: recFreq, interval: 1 } : null,
        }
      : {
          title,
          location,
          description,
          allDay: false,
          startAt: new Date(`${startDate}T${startTime}:00`).toISOString(),
          endAt: new Date(`${startDate}T${endTime}:00`).toISOString(),
          timezone,
          recurrence: recFreq ? { freq: recFreq, interval: 1 } : null,
        };

    const res = await createEventAction(payload);
    setCreating(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Event created.');
    setTitle('');
    setLocation('');
    setDescription('');
    setRecFreq('');
    setCreateOpen(false);
    router.refresh();
  };

  const handleDelete = async (scope: 'this' | 'all') => {
    if (!selectedEvent) return;
    setDeleting(true);
    const res = await deleteEventAction({
      id: selectedEvent.eventId,
      scope,
      originalStart: selectedEvent.originalStart,
    });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(scope === 'this' ? 'Occurrence cancelled.' : 'Event deleted.');
    setSelectedEvent(null);
    router.refresh();
  };

  const anchorMonth = anchorDate.slice(0, 7);

  return (
    <div className="space-y-5">
      {/* Calendar Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href={`/planner/calendar?view=${view}&date=${prevDate}`}
            aria-label="Previous period"
            className={buttonVariants({ variant: 'secondary', size: 'icon' })}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href={`/planner/calendar?view=${view}&date=${todayLocal}`}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            Today
          </Link>
          <Link
            href={`/planner/calendar?view=${view}&date=${nextDate}`}
            aria-label="Next period"
            className={buttonVariants({ variant: 'secondary', size: 'icon' })}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <span className="ml-2 text-[0.9375rem] font-semibold text-text-primary">
            {anchorDate} <span className="text-[0.75rem] font-normal text-text-secondary">({timezone})</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[10px] border border-border bg-surface p-0.5">
            {(['month', 'week', 'day'] as const).map((v) => (
              <Link
                key={v}
                href={`/planner/calendar?view=${v}&date=${anchorDate}`}
                className={cn(
                  'rounded-[8px] px-3 py-1.5 text-[0.8125rem] font-medium capitalize transition-colors',
                  view === v
                    ? 'bg-primary text-primary-foreground'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                {v}
              </Link>
            ))}
          </div>

          <Button type="button" onClick={() => setCreateOpen((o) => !o)}>
            {createOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            <span>{createOpen ? 'Cancel' : 'New event'}</span>
          </Button>
        </div>
      </div>

      {createOpen ? (
        <Card>
          <CardHeader>
            <CardTitle>Create calendar event</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="ev-title">Title</Label>
                <Input
                  id="ev-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Deep work block, Team sync, Dentist"
                />
              </div>

              <div className="flex items-center gap-2 md:col-span-2">
                <input
                  id="ev-all-day"
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <Label htmlFor="ev-all-day">All-day event</Label>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ev-start-date">Date</Label>
                <Input
                  id="ev-start-date"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (endDate < e.target.value) setEndDate(e.target.value);
                  }}
                />
              </div>

              {allDay ? (
                <div className="space-y-1.5">
                  <Label htmlFor="ev-end-date">End date (inclusive)</Label>
                  <Input
                    id="ev-end-date"
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-start-time">Start time</Label>
                    <Input
                      id="ev-start-time"
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-end-time">End time</Label>
                    <Input
                      id="ev-end-time"
                      type="time"
                      required
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="ev-location">Location (optional)</Label>
                <Input
                  id="ev-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Room, address, or meeting link"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ev-rec">Repeat</Label>
                <Select
                  id="ev-rec"
                  value={recFreq}
                  onChange={(e) => setRecFreq(e.target.value as typeof recFreq)}
                >
                  <option value="">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </Select>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="ev-desc">Notes (optional)</Label>
                <Textarea
                  id="ev-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 md:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? 'Creating…' : 'Create event'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {selectedEvent ? (
        <Card className="border-primary/50">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[1rem] font-semibold text-text-primary">
                  {selectedEvent.title}
                </h3>
                {selectedEvent.isRecurring ? (
                  <Badge variant="primary">
                    <Repeat className="mr-1 h-3 w-3" aria-hidden="true" />
                    Recurring
                  </Badge>
                ) : null}
              </div>
              <p className="text-[0.8125rem] text-text-secondary">
                {selectedEvent.startDate}
                {selectedEvent.allDay
                  ? ' · All day'
                  : ` · ${formatTimeInTz(selectedEvent.startAt, timezone)} – ${formatTimeInTz(selectedEvent.endAt, timezone)}`}
              </p>
              {selectedEvent.location ? (
                <p className="inline-flex items-center gap-1 text-[0.8125rem] text-text-secondary">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {selectedEvent.location}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedEvent.isRecurring ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={deleting}
                  onClick={() => void handleDelete('this')}
                >
                  Cancel this occurrence
                </Button>
              ) : null}
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={deleting}
                onClick={() => void handleDelete('all')}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {selectedEvent.isRecurring ? 'Delete series' : 'Delete event'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close event panel"
                onClick={() => setSelectedEvent(null)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Calendar Grid */}
      <div
        className={cn(
          'grid gap-2',
          view === 'month' && 'grid-cols-1 sm:grid-cols-7',
          view === 'week' && 'grid-cols-1 md:grid-cols-7',
          view === 'day' && 'grid-cols-1',
        )}
      >
        {days.map((day) => {
          const dayEvents = events.filter((e) => e.startDate <= day && e.endDate >= day);
          const dayTasks = tasks.filter((t) => (t.scheduled_date ?? t.due_date) === day);
          const isToday = day === todayLocal;
          const outOfMonth = view === 'month' && day.slice(0, 7) !== anchorMonth;

          return (
            <div
              key={day}
              className={cn(
                'flex min-h-32 flex-col rounded-[12px] border border-border bg-surface p-2.5',
                isToday && 'border-primary ring-1 ring-primary/30',
                outOfMonth && 'bg-surface-sunken/40 opacity-65',
              )}
            >
              <div className="mb-2 flex items-center justify-between">
                <Link
                  href={`/planner/calendar?view=day&date=${day}`}
                  className={cn(
                    'text-[0.75rem] font-semibold tabular-nums hover:text-primary',
                    isToday ? 'text-primary' : 'text-text-secondary',
                  )}
                >
                  {view === 'month' ? day.slice(8) : day}
                </Link>
                {isToday ? <Badge variant="primary">Today</Badge> : null}
              </div>

              <div className="space-y-1.5">
                {dayEvents.map((ev) => (
                  <button
                    key={ev.occurrenceKey}
                    type="button"
                    onClick={() => setSelectedEvent(ev)}
                    className="block w-full cursor-pointer truncate rounded-[6px] bg-primary-soft px-2 py-1 text-left text-[0.75rem] font-medium text-primary hover:bg-primary/20"
                  >
                    {!ev.allDay ? `${formatTimeInTz(ev.startAt, timezone)} ` : ''}
                    {ev.title}
                  </button>
                ))}
                {dayTasks.map((t) => (
                  <Link
                    key={t.id}
                    href={`/planner/tasks/${t.id}`}
                    className={cn(
                      'block truncate rounded-[6px] border border-border bg-surface-sunken px-2 py-1 text-[0.75rem] hover:border-border-strong',
                      t.status === 'done'
                        ? 'text-text-tertiary line-through'
                        : 'text-text-primary',
                    )}
                  >
                    ✓ {t.title}
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
