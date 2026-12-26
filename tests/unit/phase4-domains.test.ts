import { describe, expect, it } from 'vitest';
import {
  computeStorageQuotaState,
  formatBytes,
  isAllowedDocumentMime,
  isPreviewableMime,
  sanitizeFileName,
  verifyMagicBytesForMime,
} from '@/features/vault/domain/files';
import {
  computeCertificationExpiryState,
  computeCertificationReminderIso,
  computeProjectProgress,
  computeSkillGap,
  isSafeHttpsUrl,
} from '@/features/career/domain/progress';
import {
  buildJournalCalendarMonth,
  buildJournalZipFiles,
  formatJournalEntryMarkdown,
} from '@/features/journal/domain/journal';
import { buildZipArchive, crc32 } from '@/lib/utils/zip';

describe('Vault Documents domain & magic-byte security', () => {
  it('sanitizes filenames against traversal and NTFS reserved characters', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('Resume: 2026*Final?.pdf')).toBe('Resume__2026_Final_.pdf');
    expect(sanitizeFileName('   ...   ')).toBe('document.bin');
  });

  it('enforces MIME allowlist and forbids SVG / HTML', () => {
    expect(isAllowedDocumentMime('application/pdf')).toBe(true);
    expect(isAllowedDocumentMime('image/png')).toBe(true);
    expect(isAllowedDocumentMime('image/svg+xml')).toBe(false);
    expect(isAllowedDocumentMime('text/html')).toBe(false);
    expect(isPreviewableMime('application/pdf')).toBe(true);
    expect(isPreviewableMime('image/webp')).toBe(true);
    expect(
      isPreviewableMime('application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    ).toBe(false);
  });

  it('verifies magic bytes and rejects spoofed HTML/SVG disguised as PDF/PNG/TXT', () => {
    const validPdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const validJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    const validWebp = new TextEncoder().encode('RIFFxxxxWEBP');
    const validGif = new TextEncoder().encode('GIF89a...');
    const validDocx = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const htmlSpoof = new TextEncoder().encode('<!DOCTYPE html><script>alert(1)</script>');
    const svgSpoof = new TextEncoder().encode('<svg onload=alert(1)></svg>');
    const validMd = new TextEncoder().encode('# Architecture Notes\nHello world');
    const binaryNull = new Uint8Array([0x48, 0x69, 0x00, 0x21]);

    expect(verifyMagicBytesForMime(validPdf, 'application/pdf')).toBe('application/pdf');
    expect(verifyMagicBytesForMime(validPng, 'image/png')).toBe('image/png');
    expect(verifyMagicBytesForMime(validJpg, 'image/jpeg')).toBe('image/jpeg');
    expect(verifyMagicBytesForMime(validWebp, 'image/webp')).toBe('image/webp');
    expect(verifyMagicBytesForMime(validGif, 'image/gif')).toBe('image/gif');
    expect(
      verifyMagicBytesForMime(
        validDocx,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ),
    ).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(verifyMagicBytesForMime(validMd, 'text/markdown')).toBe('text/markdown');

    expect(verifyMagicBytesForMime(htmlSpoof, 'application/pdf')).toBeNull();
    expect(verifyMagicBytesForMime(svgSpoof, 'image/png')).toBeNull();
    expect(verifyMagicBytesForMime(htmlSpoof, 'text/plain')).toBeNull();
    expect(verifyMagicBytesForMime(svgSpoof, 'text/markdown')).toBeNull();
    expect(verifyMagicBytesForMime(binaryNull, 'text/plain')).toBeNull();
  });

  it('formats byte sizes and computes storage quota states', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe('2.00 GB');

    expect(computeStorageQuotaState(85, 100)).toMatchObject({
      percentUsed: 85,
      remainingBytes: 15,
      isNearLimit: true,
      isOverLimit: false,
    });
    expect(computeStorageQuotaState(100, 100).isOverLimit).toBe(true);
    expect(computeStorageQuotaState(500, null).quotaBytes).toBeNull();
  });
});

describe('Career & Skills domain calculations', () => {
  it('computes project progress across milestones, tasks, and manual modes', () => {
    expect(
      computeProjectProgress(
        { progress_mode: 'milestones', manual_progress: 0 },
        [{ completed_at: '2026-03-01T00:00:00Z' }, { completed_at: null }],
        [],
      ),
    ).toEqual({ percent: 50, label: '1 / 2 milestones' });

    expect(
      computeProjectProgress(
        { progress_mode: 'tasks', manual_progress: 0 },
        [],
        [{ status: 'done' }, { status: 'todo' }, { status: 'cancelled' }],
      ),
    ).toEqual({ percent: 50, label: '1 / 2 tasks' });

    expect(
      computeProjectProgress({ progress_mode: 'manual', manual_progress: 75 }, [], []),
    ).toEqual({ percent: 75, label: '75% manual' });
  });

  it('evaluates certification expiry states, 30-day reminders, skill gap, and HTTPS URLs', () => {
    expect(computeCertificationExpiryState(null, '2026-03-01')).toEqual({
      state: 'no_expiry',
      daysRemaining: null,
    });
    expect(computeCertificationExpiryState('2026-02-20', '2026-03-01')).toEqual({
      state: 'expired',
      daysRemaining: -9,
    });
    expect(computeCertificationExpiryState('2026-03-25', '2026-03-01')).toEqual({
      state: 'expiring_soon',
      daysRemaining: 24,
    });
    expect(computeCertificationExpiryState('2026-09-01', '2026-03-01').state).toBe('active');
    expect(computeCertificationReminderIso('2026-04-01')).toBe('2026-03-02T09:00:00.000Z');
    expect(computeCertificationReminderIso(null)).toBeNull();

    expect(computeSkillGap(3, 5)).toEqual({ gap: 2, achievedPct: 60 });
    expect(isSafeHttpsUrl('https://github.com/orbit')).toBe(true);
    expect(isSafeHttpsUrl('http://insecure.example')).toBe(false);
    expect(isSafeHttpsUrl('javascript:alert(1)')).toBe(false);
  });
});

describe('Journal domain & zero-dependency PKZIP builder', () => {
  it('builds a 42-cell Monday-first calendar month grid with entry counts', () => {
    const grid = buildJournalCalendarMonth(2026, 3, new Map([['2026-03-15', 2]]));
    expect(grid).toHaveLength(42);
    const mar15 = grid.find((c) => c.date === '2026-03-15');
    expect(mar15).toEqual({ date: '2026-03-15', day: 15, inMonth: true, entryCount: 2 });
  });

  it('formats Markdown export with YAML frontmatter and builds valid PKZIP archive', () => {
    const entries = [
      {
        id: 'j-1',
        entryDate: '2026-03-15',
        title: 'Calm Sunday',
        contentMd: 'Reviewed weekly goals.',
        mood: 'good' as const,
        tags: ['reflection', 'weekly'],
        isFavorite: true,
        createdAt: '2026-03-15T10:00:00Z',
        updatedAt: '2026-03-15T10:05:00Z',
      },
    ];

    const md = formatJournalEntryMarkdown(entries[0]!);
    expect(md).toContain('date: 2026-03-15');
    expect(md).toContain('mood: good');
    expect(md).toContain('# Calm Sunday');

    const files = buildJournalZipFiles(entries);
    expect(files).toHaveLength(2);
    expect(files[1]!.name).toBe('entries/2026-03-15-calm-sunday.md');

    // Standard CRC32 test vector for "123456789" === 0xCBF43926
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);

    const zip = buildZipArchive(files, new Date('2026-03-15T12:00:00Z'));
    const view = new DataView(zip.buffer);
    // Local file header PK\x03\x04
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // End of central directory signature PK\x05\x06 at tail - 22
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    // Total entries count === 2
    expect(view.getUint16(zip.length - 12, true)).toBe(2);
  });
});
