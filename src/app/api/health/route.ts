import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getAiProviderStatus } from '@/lib/ai/provider';
import { parseSentryDsn } from '@/lib/monitoring/redaction';

export const dynamic = 'force-dynamic';

const APP_VERSION = '0.8.0';

function isConfiguredSecret(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && !trimmed.includes('REPLACE_ME');
}

export function GET() {
  const environment = process.env.NEXT_PUBLIC_APP_ENV ?? 'development';
  const aiStatus = getAiProviderStatus();

  return NextResponse.json(
    {
      status: 'ok',
      service: 'orbit',
      version: APP_VERSION,
      environment,
      timestamp: new Date().toISOString(),
      capabilities: {
        supabase: isSupabaseConfigured(),
        ai: aiStatus.configured,
        aiProviders: aiStatus.availableProviders.map((p) => p.id),
        billing:
          isConfiguredSecret(process.env.RAZORPAY_KEY_ID) &&
          isConfiguredSecret(process.env.RAZORPAY_KEY_SECRET) &&
          isConfiguredSecret(process.env.RAZORPAY_WEBHOOK_SECRET),
        stripe:
          isConfiguredSecret(process.env.STRIPE_SECRET_KEY) &&
          isConfiguredSecret(process.env.STRIPE_WEBHOOK_SECRET),
        googleOAuth: process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED === 'true',
        monitoring: Boolean(parseSentryDsn(process.env.NEXT_PUBLIC_SENTRY_DSN)),
      },
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'private, no-store, max-age=0',
        Pragma: 'no-cache',
      },
    },
  );
}
