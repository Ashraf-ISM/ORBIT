import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { mapDatabaseError, OrbitError, type ErrorCode } from '@/lib/errors';
import { aiChatRequestSchema } from '@/features/ai/schemas';
import { runOrbitAiChat } from '@/features/ai/server/orchestrator';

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
    case 'CONFLICT':
      return 409;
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
    const parsed = aiChatRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION',
            message: parsed.error.issues[0]?.message ?? 'Invalid chat payload.',
          },
        },
        { status: 400 },
      );
    }

    const result = await runOrbitAiChat({
      ctx,
      conversationId: parsed.data.conversationId ?? null,
      message: parsed.data.message,
      transientHistory: parsed.data.transientHistory,
      preferredProvider: parsed.data.provider,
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
