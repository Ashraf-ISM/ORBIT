import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { generateIcsCalendar, type IcsEventInput } from '@/features/planner/domain/ics';

export const dynamic = 'force-dynamic';

/**
 * Authenticated BFF download of the signed-in user's calendar events and due tasks as `.ics`.
 */
export async function GET() {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in required.' } }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  const [eventsRes, tasksRes] = await Promise.all([
    supabase
      .from('calendar_events')
      .select('id, title, description, location, all_day, start_at, end_at, start_date, end_date, updated_at')
      .order('created_at', { ascending: false })
      .limit(400),
    supabase
      .from('tasks')
      .select('id, title, description, due_date, status, updated_at')
      .in('status', ['todo', 'in_progress', 'blocked'])
      .not('due_date', 'is', null)
      .limit(200),
  ]);

  const items: IcsEventInput[] = [
    ...(eventsRes.data ?? []).map((ev) => ({
      uid: `event-${ev.id}`,
      title: ev.title,
      description: ev.description,
      location: ev.location,
      allDay: ev.all_day,
      startAtIso: ev.start_at,
      endAtIso: ev.end_at,
      startDate: ev.start_date,
      endDate: ev.end_date,
      updatedAtIso: ev.updated_at,
    })),
    ...(tasksRes.data ?? [])
      .filter((t): t is typeof t & { due_date: string } => Boolean(t.due_date))
      .map((t) => ({
        uid: `task-${t.id}`,
        title: `[Task] ${t.title}`,
        description: t.description,
        allDay: true,
        startDate: t.due_date,
        endDate: t.due_date,
        updatedAtIso: t.updated_at,
      })),
  ];

  const icsBody = generateIcsCalendar({
    calendarName: `ORBIT — ${ctx.profile.display_name}`,
    timezone: ctx.profile.timezone || 'Asia/Kolkata',
    events: items,
  });

  return new NextResponse(icsBody, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="orbit-calendar.ics"',
      'Cache-Control': 'private, no-store, max-age=0',
    },
  });
}
