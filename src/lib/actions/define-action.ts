import 'server-only';
import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import type { z } from 'zod';
import { getWorkspaceContext, type WorkspaceContext } from '@/lib/auth/session';
import { can, type FeatureKey } from '@/lib/entitlements';
import { mapDatabaseError, OrbitError, type ActionResult } from '@/lib/errors';
import { hashUserIdForLog, logger } from '@/lib/logger';
import { reportServerError } from '@/lib/monitoring/server';
import { enforceRateLimit } from '@/lib/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface ActionContext extends WorkspaceContext {
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  requestId: string;
  now: Date;
}

export interface DefineActionOptions<TSchema extends z.ZodType, TOutput> {
  name: string;
  schema: TSchema;
  allowMissingConsent?: boolean;
  rateLimit?: { bucket: string; max: number; windowSec: number };
  entitlement?: FeatureKey;
  revalidatePaths?: string[];
  handler: (args: { input: z.infer<TSchema>; ctx: ActionContext }) => Promise<TOutput>;
}

/**
 * Standard Server Action wrapper (`docs/api/09-api-and-server-actions.md §2`).
 * Resolves user server-side, enforces consent gate (ADR-05), validates Zod schema,
 * enforces rate limit & entitlement, maps DB errors, logs with redaction, and revalidates paths.
 */
export function defineAction<TSchema extends z.ZodType, TOutput>(
  options: DefineActionOptions<TSchema, TOutput>,
): (rawInput: unknown) => Promise<ActionResult<TOutput>> {
  return async (rawInput: unknown): Promise<ActionResult<TOutput>> => {
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    let userHash = 'anon';

    try {
      const workspaceCtx = await getWorkspaceContext();
      if (!workspaceCtx) {
        throw new OrbitError('UNAUTHENTICATED', 'Please sign in to continue.');
      }

      userHash = hashUserIdForLog(workspaceCtx.user.id);

      if (!options.allowMissingConsent && !workspaceCtx.consentsComplete) {
        throw new OrbitError(
          'CONSENT_REQUIRED',
          'Please confirm your age and accept Terms and Privacy Policy before continuing.',
        );
      }

      const parsed = options.schema.safeParse(rawInput);
      if (!parsed.success) {
        const fieldErrors: Record<string, string[]> = {};
        for (const issue of parsed.error.issues) {
          const pathKey = issue.path.join('.') || '_form';
          const bucket = fieldErrors[pathKey] ?? [];
          bucket.push(issue.message);
          fieldErrors[pathKey] = bucket;
        }
        throw new OrbitError('VALIDATION', 'Please check the highlighted fields.', fieldErrors);
      }

      if (options.rateLimit) {
        await enforceRateLimit({
          key: `${options.rateLimit.bucket}:${workspaceCtx.user.id}`,
          max: options.rateLimit.max,
          windowSec: options.rateLimit.windowSec,
        });
      }

      if (options.entitlement) {
        const allowed = await can(options.entitlement);
        if (!allowed) {
          throw new OrbitError('PLAN_REQUIRED', 'This feature requires an upgraded plan.');
        }
      }

      const supabase = await createSupabaseServerClient();
      const data = await options.handler({
        input: parsed.data,
        ctx: {
          ...workspaceCtx,
          supabase,
          requestId,
          now: new Date(),
        },
      });

      if (options.revalidatePaths) {
        for (const p of options.revalidatePaths) {
          revalidatePath(p);
        }
      }

      logger.info({
        action: options.name,
        userHash,
        requestId,
        durationMs: Date.now() - startedAt,
        outcome: 'ok',
      });

      return { ok: true, data };
    } catch (err) {
      const mapped = mapDatabaseError(err);
      if (mapped.code === 'INTERNAL') {
        void reportServerError(err, {
          area: `action:${options.name}`,
          requestId,
          userHash,
        });
      } else {
        logger.warn({
          action: options.name,
          userHash,
          requestId,
          durationMs: Date.now() - startedAt,
          outcome: mapped.code,
        });
      }

      return {
        ok: false,
        error: {
          code: mapped.code,
          message: mapped.message,
          fieldErrors: mapped.fieldErrors,
          requestId,
        },
      };
    }
  };
}
