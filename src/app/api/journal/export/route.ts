import { NextResponse, type NextRequest } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { enforceRateLimit } from '@/lib/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { buildZipArchive } from '@/lib/utils/zip';
import { buildJournalZipFiles, type ExportableJournalEntry } from '@/features/journal/domain/journal';

export async function GET(request: NextRequest) {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!ctx.consentsComplete) {
    return NextResponse.json({ error: 'Onboarding consent required.' }, { status: 403 });
  }

  try {
    await enforceRateLimit({
      key: `journal.export:${ctx.user.id}`,
      max: 10,
      windowSec: 60,
    });
  } catch {
    return NextResponse.json(
      { error: 'Too many exports. Please wait a minute and try again.' },
      { status: 429 },
    );
  }

  const format = request.nextUrl.searchParams.get('format') === 'md-zip' ? 'md-zip' : 'json';
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from('journal_entries')
    .select('*')
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(5000);

  if (error) {
    return NextResponse.json({ error: 'Unable to export journal entries.' }, { status: 500 });
  }

  const entries: ExportableJournalEntry[] = (data ?? []).map((r) => ({
    id: r.id,
    entryDate: r.entry_date,
    title: r.title,
    contentMd: r.content_md,
    mood: r.mood,
    tags: r.tags ?? [],
    isFavorite: r.is_favorite,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const stamp = todayLocal(ctx.profile.timezone);

  if (format === 'md-zip') {
    const zipBytes = buildZipArchive(buildJournalZipFiles(entries));
    return new NextResponse(Buffer.from(zipBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="orbit-journal-${stamp}.zip"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      count: entries.length,
      entries,
    },
    null,
    2,
  );

  return new NextResponse(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="orbit-journal-${stamp}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
