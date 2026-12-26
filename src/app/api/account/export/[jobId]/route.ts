import { NextResponse, type NextRequest } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Issues a 15-minute private signed download redirect for a ready export_jobs archive (AUTH-08).
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!ctx.consentsComplete) {
    return NextResponse.json({ error: 'Onboarding consent required.' }, { status: 403 });
  }

  const { jobId } = await context.params;
  if (!UUID_RE.test(jobId)) {
    return NextResponse.json({ error: 'Export job not found.' }, { status: 404 });
  }

  // Strictly enforce ownership via user-scoped RLS client
  const supabase = await createSupabaseServerClient();
  const { data: job, error } = await supabase
    .from('export_jobs')
    .select('*')
    .eq('id', jobId)
    .maybeSingle();

  if (error || !job) {
    return NextResponse.json({ error: 'Export job not found.' }, { status: 404 });
  }

  if (job.status !== 'ready' || !job.storage_path) {
    return NextResponse.json({ error: `Export archive is not ready (${job.status}).` }, { status: 409 });
  }

  if (new Date(job.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: 'Export archive has expired. Please generate a new export.' }, { status: 410 });
  }

  const admin = createSupabaseAdminClient();
  const fileName = job.storage_path.split('/').pop() ?? 'orbit-export.zip';
  const { data: signed, error: signErr } = await admin.storage
    .from('exports')
    .createSignedUrl(job.storage_path, 900, { download: fileName }); // 15-minute signed URL

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json({ error: 'Unable to create signed export download link.' }, { status: 500 });
  }

  const response = NextResponse.redirect(signed.signedUrl, 302);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
