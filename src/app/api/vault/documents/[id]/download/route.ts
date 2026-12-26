import { NextResponse, type NextRequest } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { mapDatabaseError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { createDocumentSignedDownloadUrl } from '@/features/vault/server/storage';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!ctx.consentsComplete) {
    return NextResponse.json({ error: 'Onboarding consent required.' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  }

  try {
    await enforceRateLimit({
      key: `vault.download:${ctx.user.id}`,
      max: 60,
      windowSec: 60,
    });

    const inline = request.nextUrl.searchParams.get('inline') === '1';
    const { signedUrl } = await createDocumentSignedDownloadUrl(ctx.user.id, id, inline);

    const response = NextResponse.redirect(signedUrl, 302);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (err) {
    const mapped = mapDatabaseError(err);
    const status =
      mapped.code === 'NOT_FOUND'
        ? 404
        : mapped.code === 'RATE_LIMITED'
          ? 429
          : mapped.code === 'FORBIDDEN'
            ? 403
            : 500;
    return NextResponse.json({ error: mapped.message }, { status });
  }
}
