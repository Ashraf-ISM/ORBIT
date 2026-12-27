import { NextResponse } from 'next/server';
import { buildAssetLinksPayload } from '@/lib/pwa/android';

/**
 * Serves Google Digital Asset Links for Android App Links & Trusted Web Activity (TWA)
 * Play Store verification (`https://<domain>/.well-known/assetlinks.json`).
 *
 * Configure in your hosting environment:
 *   ANDROID_APP_PACKAGE_NAME=com.orbitpos.app
 *   ANDROID_SHA256_CERT_FINGERPRINTS=AA:BB:...,CC:DD:...
 */
export async function GET() {
  const statements = buildAssetLinksPayload({
    packageName: process.env.ANDROID_APP_PACKAGE_NAME,
    fingerprintsRaw: process.env.ANDROID_SHA256_CERT_FINGERPRINTS,
  });

  return NextResponse.json(statements, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
