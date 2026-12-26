import { NextResponse, type NextRequest } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { remaining } from '@/lib/entitlements';
import { enforceRateLimit } from '@/lib/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { MAX_CSV_IMPORT_ROWS, parseCsvText } from '@/features/finance/domain/csv';

const MAX_CSV_BYTES = 5 * 1024 * 1024; // 5 MiB (FIN-12, ADR-08)

export async function POST(request: NextRequest) {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!ctx.consentsComplete) {
    return NextResponse.json({ error: 'Onboarding consent required.' }, { status: 403 });
  }

  try {
    await enforceRateLimit({
      key: `finance.import_preview:${ctx.user.id}`,
      max: 15,
      windowSec: 60,
    });
  } catch {
    return NextResponse.json(
      { error: 'Too many uploads. Please wait a minute and try again.' },
      { status: 429 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Expected multipart form data with a CSV file.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Please select a CSV file to upload.' }, { status: 400 });
  }

  if (file.size === 0) {
    return NextResponse.json({ error: 'Uploaded CSV file is empty.' }, { status: 400 });
  }

  if (file.size > MAX_CSV_BYTES) {
    return NextResponse.json(
      { error: 'CSV file exceeds the 5 MB limit. Split the file into smaller batches.' },
      { status: 413 },
    );
  }

  const safeFileName = (file.name || 'statement.csv').replace(/[^\w.\-\s()]/g, '_').slice(0, 200);
  if (!safeFileName.toLowerCase().endsWith('.csv') && !file.type.includes('csv') && !file.type.includes('text')) {
    return NextResponse.json({ error: 'Only .csv files are supported.' }, { status: 400 });
  }

  const text = await file.text();
  const parsed = parseCsvText(text);
  if (parsed.headers.length < 2 || parsed.rows.length === 0) {
    return NextResponse.json(
      { error: 'CSV must contain a header row and at least one transaction row.' },
      { status: 400 },
    );
  }

  if (parsed.rows.length > MAX_CSV_IMPORT_ROWS) {
    return NextResponse.json(
      { error: `CSV exceeds maximum ${MAX_CSV_IMPORT_ROWS} rows per upload.` },
      { status: 400 },
    );
  }

  const remainingQuota = await remaining('finance.csv_import');
  const supabase = await createSupabaseServerClient();

  // Clean up any expired previews for this user before storing a new one.
  await supabase
    .from('import_previews')
    .delete()
    .lt('expires_at', new Date().toISOString());

  const { data: preview, error } = await supabase
    .from('import_previews')
    .insert({
      user_id: ctx.user.id,
      file_name: safeFileName,
      headers: parsed.headers,
      rows: parsed.rows,
      row_count: parsed.rows.length,
    })
    .select('id, file_name, row_count, expires_at')
    .single();

  if (error) {
    return NextResponse.json({ error: 'Failed to store CSV preview.' }, { status: 500 });
  }

  return NextResponse.json({
    previewId: preview.id,
    fileName: preview.file_name,
    headers: parsed.headers,
    sampleRows: parsed.rows.slice(0, 12),
    rowCount: preview.row_count,
    expiresAt: preview.expires_at,
    remainingQuota,
  });
}
