import type { MoodLevel } from '@/types/database';
import type { ZipInputFile } from '@/lib/utils/zip';

/**
 * Pure Private Journal domain helpers: neutral 5-point moods, calendar grid,
 * and Markdown / JSON export builders (JRN-01..JRN-05).
 */

export const MOOD_OPTIONS: ReadonlyArray<{
  value: MoodLevel;
  label: string;
  description: string;
}> = [
  { value: 'low', label: 'Low', description: 'Heavy, tired, or drained' },
  { value: 'uneasy', label: 'Uneasy', description: 'Restless, tense, or uncertain' },
  { value: 'steady', label: 'Steady', description: 'Neutral, calm, or balanced' },
  { value: 'good', label: 'Good', description: 'Clear, grounded, or content' },
  { value: 'energized', label: 'Energized', description: 'Focused, inspired, or uplifted' },
] as const;

export const MOOD_LABEL_MAP: Record<MoodLevel, string> = {
  low: 'Low',
  uneasy: 'Uneasy',
  steady: 'Steady',
  good: 'Good',
  energized: 'Energized',
};

export interface JournalCalendarCell {
  date: string;
  day: number;
  inMonth: boolean;
  entryCount: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatYmd(year: number, month1Based: number, day: number): string {
  return `${year}-${pad2(month1Based)}-${pad2(day)}`;
}

/**
 * Builds a 42-day (6-week) calendar grid starting on Monday (ISO) for a month.
 */
export function buildJournalCalendarMonth(
  year: number,
  month1Based: number,
  entryDateCounts: ReadonlyMap<string, number>,
): JournalCalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, month1Based - 1, 1));
  const jsDow = firstOfMonth.getUTCDay(); // 0=Sun..6=Sat
  const mondayOffset = (jsDow + 6) % 7; // 0=Mon..6=Sun

  const cells: JournalCalendarCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const dt = new Date(Date.UTC(year, month1Based - 1, 1 - mondayOffset + i));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth() + 1;
    const d = dt.getUTCDate();
    const ymd = formatYmd(y, m, d);
    cells.push({
      date: ymd,
      day: d,
      inMonth: y === year && m === month1Based,
      entryCount: entryDateCounts.get(ymd) ?? 0,
    });
  }
  return cells;
}

export interface ExportableJournalEntry {
  id: string;
  entryDate: string;
  title: string;
  contentMd: string;
  mood: MoodLevel | null;
  tags: string[];
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

function yamlEscape(val: string): string {
  return `"${val.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function formatJournalEntryMarkdown(entry: ExportableJournalEntry): string {
  const lines = [
    '---',
    `id: ${yamlEscape(entry.id)}`,
    `date: ${entry.entryDate}`,
    `title: ${yamlEscape(entry.title || `Journal ${entry.entryDate}`)}`,
    `mood: ${entry.mood ?? 'none'}`,
    `favorite: ${entry.isFavorite ? 'true' : 'false'}`,
    `tags: [${entry.tags.map(yamlEscape).join(', ')}]`,
    `created_at: ${yamlEscape(entry.createdAt)}`,
    `updated_at: ${yamlEscape(entry.updatedAt)}`,
    '---',
    '',
    entry.title ? `# ${entry.title}` : `# Journal — ${entry.entryDate}`,
    '',
    entry.contentMd.trim(),
    '',
  ];
  return lines.join('\n');
}

function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function buildJournalZipFiles(entries: ReadonlyArray<ExportableJournalEntry>): ZipInputFile[] {
  const files: ZipInputFile[] = [
    {
      name: 'journal-export.json',
      content: JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          count: entries.length,
          entries,
        },
        null,
        2,
      ),
    },
  ];

  for (const entry of entries) {
    const slug = slugifyTitle(entry.title);
    const fileName = slug ? `entries/${entry.entryDate}-${slug}.md` : `entries/${entry.entryDate}.md`;
    files.push({
      name: fileName,
      content: formatJournalEntryMarkdown(entry),
    });
  }

  return files;
}
