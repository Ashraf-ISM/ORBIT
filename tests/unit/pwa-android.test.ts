import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';
import {
  buildAssetLinksPayload,
  DEFAULT_ANDROID_PACKAGE_NAME,
  isValidAndroidPackageName,
  normalizeSha256Fingerprint,
  parseSha256Fingerprints,
} from '@/lib/pwa/android';

const SAMPLE_FP_1 =
  'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
const SAMPLE_FP_2_PLAIN =
  '11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff';

describe('Android TWA & PWA Readiness', () => {
  it('validates Android reverse-domain package names', () => {
    expect(isValidAndroidPackageName('com.orbitpos.app')).toBe(true);
    expect(isValidAndroidPackageName('in.orbit_os.mobile')).toBe(true);
    expect(isValidAndroidPackageName('InvalidUpperCase.app')).toBe(false);
    expect(isValidAndroidPackageName('singleword')).toBe(false);
  });

  it('normalizes colon-separated and plain 64-hex SHA-256 fingerprints', () => {
    expect(normalizeSha256Fingerprint(SAMPLE_FP_1.toLowerCase())).toBe(SAMPLE_FP_1);
    const normalized2 = normalizeSha256Fingerprint(SAMPLE_FP_2_PLAIN);
    expect(normalized2).toBe(
      '11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF',
    );
    expect(normalizeSha256Fingerprint('not-a-sha256')).toBeNull();
  });

  it('parses, deduplicates, and filters multiple SHA-256 fingerprints safely', () => {
    const parsed = parseSha256Fingerprints(
      `${SAMPLE_FP_1}, invalid-value, ${SAMPLE_FP_2_PLAIN}\n${SAMPLE_FP_1}`,
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toBe(SAMPLE_FP_1);
  });

  it('builds valid Digital Asset Links payload and returns empty array when unconfigured', () => {
    expect(buildAssetLinksPayload({ fingerprintsRaw: '' })).toEqual([]);

    const payload = buildAssetLinksPayload({
      packageName: 'com.orbitpos.app',
      fingerprintsRaw: `${SAMPLE_FP_1},${SAMPLE_FP_2_PLAIN}`,
    });
    expect(payload).toHaveLength(1);
    expect(payload[0]?.relation).toContain('delegate_permission/common.handle_all_urls');
    expect(payload[0]?.target.namespace).toBe('android_app');
    expect(payload[0]?.target.package_name).toBe('com.orbitpos.app');
    expect(payload[0]?.target.sha256_cert_fingerprints).toHaveLength(2);

    // Falls back safely to default package name if invalid package supplied
    const fallback = buildAssetLinksPayload({
      packageName: 'BAD PACKAGE',
      fingerprintsRaw: SAMPLE_FP_1,
    });
    expect(fallback[0]?.target.package_name).toBe(DEFAULT_ANDROID_PACKAGE_NAME);
  });

  it('publishes Android WebAPK & Play Store compliant PNG icons and shortcuts in manifest', () => {
    const m = manifest();
    expect(m.short_name).toBe('ORBIT');
    expect(m.display).toBe('standalone');
    const icons = m.icons ?? [];
    expect(icons.some((i) => i.sizes === '192x192' && i.type === 'image/png' && i.purpose === 'any')).toBe(true);
    expect(icons.some((i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'any')).toBe(true);
    expect(
      icons.some((i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'maskable'),
    ).toBe(true);
    expect((m.shortcuts ?? []).length).toBeGreaterThanOrEqual(4);
  });
});
