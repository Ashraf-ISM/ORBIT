import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { mapDatabaseError, OrbitError, type ErrorCode } from '@/lib/errors';
import { nlTransactionRequestSchema } from '@/features/ai/schemas';
import { draftNlTransactionService } from '@/features/ai/server/nl-transaction-service';

function statusForCode(code: ErrorCode): number {
  switch (code) {
    case 'UNAUTHENTICATED':
      return 401;
    case 'CONSENT_REQUIRED':
    case 'FORBIDDEN':
      return 403;
    case 'RATE_LIMITED':
    case 'QUOTA_EXCEEDED':
      return 429;
    case 'VALIDATION':
      return 400;
    case 'AI_UNAVAILABLE':
      return 503;
    default:
      return 500;
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await getWorkspaceContext();
    if (!ctx) {
      return NextResponse.json(
        { error: { code: 'UNAUTHENTICATED', message: 'Please sign in to continue.' } },
        { status: 401 },
      );
    }
    if (!ctx.consentsComplete) {
      return NextResponse.json(
        { error: { code: 'CONSENT_REQUIRED', message: 'Complete onboarding consent first.' } },
        { status: 403 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = nlTransactionRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION',
            message: parsed.error.issues[0]?.message ?? 'Enter a valid transaction description.',
          },
        },
        { status: 400 },
      );
    }

    const draft = await draftNlTransactionService({
      ctx,
      text: parsed.data.text,
      conversationId: parsed.data.conversationId ?? null,
    });

    return NextResponse.json({ ok: true, data: draft }, { status: 200 });
  } catch (err) {
    const mapped = err instanceof OrbitError ? err : mapDatabaseError(err);
    return NextResponse.json(
      { error: { code: mapped.code, message: mapped.message } },
      { status: statusForCode(mapped.code) },
    );
  }
}
