/**
 * Validates post-auth redirect targets against open redirects (08-security-and-rls.md §5).
 * Only same-origin relative paths starting with `/` (and never `//` or `/\`) are permitted.
 */
export function sanitizeNextPath(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  if (/[\r\n]/.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed, 'https://orbit.invalid');
    if (parsed.origin !== 'https://orbit.invalid') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
