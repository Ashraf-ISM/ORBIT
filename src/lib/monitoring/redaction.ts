/**
 * Pure error & telemetry redaction helpers + Sentry DSN parser.
 * Never logs passwords, auth tokens, cookies, API keys, JWTs, emails,
 * or private user content (notes, journal entries, financial descriptions).
 */

const SENSITIVE_KEY_PATTERN =
  /pass(word|phrase)?|secret|token|cookie|authorization|api[-_]?key|signature|hmac|content_?md|journal|notes?|email|credit[-_]?card|cvv|pan|aadhaar/i;

const SECRET_VALUE_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, replacement: 'Bearer [REDACTED]' },
  { pattern: /\bsb_secret_[A-Za-z0-9_-]{6,}\b/g, replacement: '[REDACTED_SUPABASE_SECRET]' },
  { pattern: /\bsb_publishable_[A-Za-z0-9_-]{6,}\b/g, replacement: '[REDACTED_SUPABASE_KEY]' },
  { pattern: /\bsk-[A-Za-z0-9_-]{12,}\b/g, replacement: '[REDACTED_API_KEY]' },
  { pattern: /\bsk_(?:live|test)_[A-Za-z0-9]{12,}\b/g, replacement: '[REDACTED_STRIPE_KEY]' },
  { pattern: /\bwhsec_[A-Za-z0-9]{12,}\b/g, replacement: '[REDACTED_WEBHOOK_SECRET]' },
  { pattern: /\brzp_(?:live|test)_[A-Za-z0-9]{6,}\b/g, replacement: '[REDACTED_RAZORPAY_KEY]' },
  {
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    replacement: '[REDACTED_JWT]',
  },
  {
    pattern: /([?&](?:token|access_token|refresh_token|secret|password|key|code)=)[^&\s]+/gi,
    replacement: '$1[REDACTED]',
  },
];

export function redactSecretPatterns(input: string): string {
  let out = input;
  for (const { pattern, replacement } of SECRET_VALUE_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function redactSensitiveData(value: unknown, maxDepth = 6): unknown {
  if (maxDepth <= 0) return '[MAX_DEPTH]';
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    return redactSecretPatterns(value);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactSecretPatterns(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitiveData(item, maxDepth - 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitiveData(val, maxDepth - 1);
      }
    }
    return out;
  }

  return String(value);
}

export interface ParsedSentryDsn {
  endpoint: string;
  publicKey: string;
  projectId: string;
}

/**
 * Parses a standard Sentry DSN (`https://<key>@<host>/<projectId>`) into an HTTP Envelope endpoint.
 */
export function parseSentryDsn(rawDsn: string | undefined): ParsedSentryDsn | null {
  if (!rawDsn || !rawDsn.trim()) return null;
  try {
    const url = new URL(rawDsn.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const publicKey = url.username;
    const segments = url.pathname.split('/').filter(Boolean);
    const projectId = segments.at(-1);
    if (!publicKey || !projectId || !/^\d+$/.test(projectId)) return null;
    const prefix = segments.length > 1 ? `/${segments.slice(0, -1).join('/')}` : '';
    return {
      endpoint: `${url.protocol}//${url.host}${prefix}/api/${projectId}/envelope/`,
      publicKey,
      projectId,
    };
  } catch {
    return null;
  }
}
