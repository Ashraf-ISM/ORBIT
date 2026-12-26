import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/auth/session';
import { mapDatabaseError, OrbitError, type ErrorCode } from '@/lib/errors';
import { documentAiActionSchema } from '@/features/ai/schemas';
import { runDocumentAiAction } from '@/features/ai/server/documents-ai';

function statusForCode(code: ErrorCode): number {
  switch (code) {
    case 'UNAUTHENTICATED':
      return 401;
    case 'CONSENT_REQUIRED':
    case 'FORBIDDEN':
      return 403;
    case 'PLAN_REQUIRED':
      return 402;
    case 'QUOTA_EXCEEDED':
    case 'RATE_LIMITED':
      return 429;
    case 'NOT_FOUND':
      return 404;
    case 'VALIDATION':
      return 400;
    case 'AI_UNAVAILABLE':
      return 503;
    default:
      return 500;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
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

    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Document not found.' } },
        { status: 404 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = documentAiActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION',
            message: parsed.error.issues[0]?.message ?? 'Invalid document AI action.',
          },
        },
        { status: 400 },
      );
    }

    const result = await runDocumentAiAction({
      ctx,
      documentId: id,
      action: parsed.data.action,
      question: parsed.data.question,
    });

    return NextResponse.json({ ok: true, data: result }, { status: 200 });
  } catch (err) {
    const mapped = err instanceof OrbitError ? err : mapDatabaseError(err);
    return NextResponse.json(
      { error: { code: mapped.code, message: mapped.message } },
      { status: statusForCode(mapped.code) },
    );
  }
}
