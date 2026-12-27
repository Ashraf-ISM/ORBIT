/**
 * Pure Android TWA (Trusted Web Activity) & PWA helpers.
 * Generates Google Digital Asset Links (`/.well-known/assetlinks.json`)
 * so Android WebAPK / Play Store TWA runs full-screen without a browser URL bar.
 */

export const DEFAULT_ANDROID_PACKAGE_NAME = 'com.orbitpos.app';

const ANDROID_PACKAGE_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const SHA256_COLON_RE = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const SHA256_PLAIN_RE = /^[0-9A-F]{64}$/;

export function isValidAndroidPackageName(packageName: string): boolean {
  return ANDROID_PACKAGE_RE.test(packageName.trim());
}

/**
 * Normalizes a single SHA-256 certificate fingerprint to uppercase colon-delimited format
 * (`AA:BB:...`) required by Google Digital Asset Links. Returns null if malformed.
 */
export function normalizeSha256Fingerprint(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return null;
  if (SHA256_COLON_RE.test(cleaned)) return cleaned;
  if (SHA256_PLAIN_RE.test(cleaned)) {
    return cleaned.match(/.{2}/g)?.join(':') ?? null;
  }
  return null;
}

/**
 * Parses comma- or newline-separated SHA-256 certificate fingerprints from env configuration,
 * deduplicating and dropping any invalid values safely.
 */
export function parseSha256Fingerprints(raw: string | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,\n;]+/)) {
    const normalized = normalizeSha256Fingerprint(part);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
  }
  return out;
}

export interface DigitalAssetLinkStatement {
  relation: string[];
  target: {
    namespace: 'android_app';
    package_name: string;
    sha256_cert_fingerprints: string[];
  };
}

/**
 * Builds the `/.well-known/assetlinks.json` array for Android App Links & TWA verification.
 * Returns an empty array when no valid fingerprints are configured yet so unverified builds
 * never advertise invalid placeholder hashes.
 */
export function buildAssetLinksPayload(options: {
  packageName?: string;
  fingerprintsRaw?: string;
}): DigitalAssetLinkStatement[] {
  const rawPkg = (options.packageName ?? '').trim();
  const packageName = isValidAndroidPackageName(rawPkg) ? rawPkg : DEFAULT_ANDROID_PACKAGE_NAME;
  const fingerprints = parseSha256Fingerprints(options.fingerprintsRaw);

  if (fingerprints.length === 0) {
    return [];
  }

  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: packageName,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}
