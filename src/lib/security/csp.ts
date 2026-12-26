/**
 * Content Security Policy (CSP) & cache-control helpers for Next.js 16 `src/proxy.ts`.
 * Pure & runtime-agnostic (safe in Edge, Node.js, and Vitest).
 */

export interface CspBuildOptions {
  nonce: string;
  supabaseUrl?: string;
  sentryDsn?: string;
  isDev: boolean;
  upgradeInsecureRequests?: boolean;
}

const NO_STORE_PREFIXES = [
  '/api',
  '/auth',
  '/dashboard',
  '/finance',
  '/planner',
  '/growth',
  '/vault',
  '/career',
  '/journal',
  '/ai',
  '/analytics',
  '/notifications',
  '/settings',
  '/onboarding',
] as const;

const STATELESS_API_PREFIXES = [
  '/api/health',
  '/api/webhooks',
  '/api/billing/reconcile',
  '/api/calendar/ics',
] as const;

function extractOrigin(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Generates a cryptographically random 128-bit base64 nonce per request.
 */
export function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  if (typeof globalThis.btoa === 'function') {
    return globalThis.btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

/**
 * Builds a strict per-request nonce CSP header compatible with Next.js 16 App Router,
 * Tailwind CSS / Radix UI, Supabase, Razorpay Checkout, and optional Sentry reporting.
 *
 * Security invariants:
 * - Never emits `'unsafe-inline'` in `script-src` (per-request nonce + `'strict-dynamic'`).
 * - Never emits `'unsafe-eval'` in production (dev-only for React stack reconstruction).
 * - Always denies framing (`frame-ancestors 'none'`) and plugins (`object-src 'none'`).
 */
export function buildContentSecurityPolicy(options: CspBuildOptions): string {
  const safeNonce = options.nonce.replace(/[^A-Za-z0-9+/=_-]/g, '');
  const supabaseOrigin = extractOrigin(options.supabaseUrl);
  const sentryOrigin = extractOrigin(options.sentryDsn);

  const scriptSources = [
    "'self'",
    `'nonce-${safeNonce}'`,
    "'strict-dynamic'",
    'https://checkout.razorpay.com',
  ];
  if (options.isDev) {
    scriptSources.push("'unsafe-eval'");
  }

  const connectSources = [
    "'self'",
    supabaseOrigin,
    'https://api.razorpay.com',
    'https://lumberjack.razorpay.com',
    sentryOrigin,
  ].filter((v): v is string => Boolean(v));

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    `script-src ${scriptSources.join(' ')}`,
    "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
    `connect-src ${connectSources.join(' ')}`,
    "worker-src 'self'",
    "manifest-src 'self'",
  ];

  if (options.upgradeInsecureRequests) {
    directives.push('upgrade-insecure-requests');
  }

  return directives.join('; ');
}

/**
 * Returns true for authenticated workspace pages, auth endpoints, and API routes
 * that must never be cached by shared proxies or CDNs.
 */
export function shouldNoStoreResponse(pathname: string): boolean {
  return NO_STORE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Returns true for stateless machine endpoints (health probe, Razorpay webhook,
 * cron reconciliation) that authenticate via shared secret or are public and do not
 * require Supabase browser cookie session refresh in `src/proxy.ts`.
 */
export function isStatelessApiPath(pathname: string): boolean {
  return STATELESS_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
