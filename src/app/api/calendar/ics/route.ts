import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { generateIcsCalendar, type IcsEventInput } from '@/features/planner/domain/ics';

export const dynamic = 'force-dynamic';

/**
 * Private token-authenticated RFC 5545 iCalendar subscription feed.
 * Compatible with Google Calendar ("Add by URL"), Apple Calendar, and Outlook.
 * Tokens are stored strictly as SHA-256 hashes and can be rotated or revoked anytime.
 */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Calendar feed unavailable.' }, { status: 503 });
  }

  const rawToken = request.nextUrl.searchParams.get('token')?.trim() ?? '';
  if (!/^[0-9a-f]{64}$/i.test(rawToken)) {
    return NextResponse.json({ error: 'Invalid calendar feed token.' }, { status: 401 });
  }

  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const admin = createSupabaseAdminClient();

  const { data: tokenRow, error: tokenErr } = await admin
    .from('calendar_feed_tokens')
    .select('id, user_id, include_tasks, include_interviews, is_enabled')
    .eq('token_hash', tokenHash)
    .eq('is_enabled', true)
    .maybeSingle();

  if (tokenErr || !tokenRow) {
    return NextResponse.json({ error: 'Calendar feed token not found or revoked.' }, { status: 401 });
  }

  const [profileRes, eventsRes, tasksRes] = await Promise.all([
    admin.from('profiles').select('display_name, timezone').eq('id', tokenRow.user_id).maybeSingle(),
    admin
      .from('calendar_events')
      .select('id, title, description, location, all_day, start_at, end_at, start_date, end_date, updated_at')
      .eq('user_id', tokenRow.user_id)
      .order('created_at', { ascending: false })
      .limit(300),
    tokenRow.include_tasks
      ? admin
          .from('tasks')
          .select('id, title, description, due_date, scheduled_date, status, updated_at')
          .eq('user_id', tokenRow.user_id)
          .in('status', ['todo', 'in_progress', 'blocked'])
          .not('due_date', 'is', null)
          .limit(200)
      : Promise.resolve({ data: [] }),
  ]);

  const tz = profileRes.data?.timezone || 'Asia/Kolkata';
  const icsEvents: IcsEventInput[] = [];

  for (const ev of eventsRes.data ?? []) {
    if (!tokenRow.include_interviews && ev.title.startsWith('Interview:')) continue;
    icsEvents.push({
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
    });
  }

  for (const task of tasksRes.data ?? []) {
    const date = task.due_date ?? task.scheduled_date;
    if (!date) continue;
    icsEvents.push({
      uid: `task-${task.id}`,
      title: `[Task] ${task.title}`,
      description: task.description,
      allDay: true,
      startDate: date,
      endDate: date,
      updatedAtIso: task.updated_at,
    });
  }

  // Stamp last access asynchronously (best-effort)
  await admin
    .from('calendar_feed_tokens')
    .update({ last_accessed_at: new Date().toISOString() })
    .eq('id', tokenRow.id);

  const icsBody = generateIcsCalendar({
    calendarName: `ORBIT — ${profileRes.data?.display_name || 'Personal Calendar'}`,
    timezone: tz,
    events: icsEvents,
  });

  return new NextResponse(icsBody, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
