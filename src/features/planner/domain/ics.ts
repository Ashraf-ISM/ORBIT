/**
 * Pure RFC 5545 iCalendar (.ics) generator & parser for Google Calendar,
 * Apple Calendar, and Outlook interoperability (Phase 8 External Integrations).
 */

export interface IcsEventInput {
  uid: string;
  title: string;
  description?: string | null;
  location?: string | null;
  allDay: boolean;
  startAtIso?: string | null;
  endAtIso?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  updatedAtIso?: string | null;
}

export interface ParsedIcsEvent {
  title: string;
  description: string;
  location: string;
  allDay: boolean;
  startDate: string | null;
  endDate: string | null;
  startAtIso: string | null;
  endAtIso: string | null;
}

const MAX_IMPORT_EVENTS = 250;

export function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function unescapeIcsText(input: string): string {
  return input
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

/**
 * Folds lines to <= 75 octets per RFC 5545 §3.1 using CRLF + single space.
 */
export function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < line.length) {
    const chunkLen = cursor === 0 ? 75 : 74;
    parts.push((cursor === 0 ? '' : ' ') + line.slice(cursor, cursor + chunkLen));
    cursor += chunkLen;
  }
  return parts.join('\r\n');
}

function formatUtcStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '19700101T000000Z';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function addOneDayYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + 1));
  return `${dt.getUTCFullYear()}${String(dt.getUTCMonth() + 1).padStart(2, '0')}${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function stripHyphens(ymd: string): string {
  return ymd.replace(/-/g, '');
}

export function generateIcsCalendar(params: {
  calendarName: string;
  timezone: string;
  events: readonly IcsEventInput[];
  generatedAtIso?: string;
}): string {
  const stamp = formatUtcStamp(params.generatedAtIso ?? new Date().toISOString());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ORBIT//Personal Operating System//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(params.calendarName)}`,
    `X-WR-TIMEZONE:${escapeIcsText(params.timezone || 'Asia/Kolkata')}`,
  ];

  for (const ev of params.events) {
    const uid = `${ev.uid.replace(/[^A-Za-z0-9._-]/g, '')}@orbit.app`;
    const dtStamp = ev.updatedAtIso ? formatUtcStamp(ev.updatedAtIso) : stamp;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title || 'Untitled event')}`);

    if (ev.allDay && ev.startDate) {
      const endDateInclusive = ev.endDate ?? ev.startDate;
      lines.push(`DTSTART;VALUE=DATE:${stripHyphens(ev.startDate)}`);
      // RFC 5545 all-day DTEND is exclusive, so add 1 calendar day.
      lines.push(`DTEND;VALUE=DATE:${addOneDayYmd(endDateInclusive)}`);
    } else if (ev.startAtIso) {
      const startUtc = formatUtcStamp(ev.startAtIso);
      const endIso =
        ev.endAtIso ?? new Date(new Date(ev.startAtIso).getTime() + 60 * 60 * 1000).toISOString();
      lines.push(`DTSTART:${startUtc}`);
      lines.push(`DTEND:${formatUtcStamp(endIso)}`);
    }

    if (ev.description && ev.description.trim()) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description.trim())}`);
    }
    if (ev.location && ev.location.trim()) {
      lines.push(`LOCATION:${escapeIcsText(ev.location.trim())}`);
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

function parseIcsDateValue(rawVal: string, isDateOnly: boolean): {
  allDay: boolean;
  dateYmd: string | null;
  iso: string | null;
} {
  const cleaned = rawVal.trim();
  const dateOnlyMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(cleaned);
  if (isDateOnly || dateOnlyMatch) {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(cleaned);
    if (!m) return { allDay: true, dateYmd: null, iso: null };
    return {
      allDay: true,
      dateYmd: `${m[1]}-${m[2]}-${m[3]}`,
      iso: null,
    };
  }

  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i.exec(cleaned);
  if (!dtMatch) return { allDay: false, dateYmd: null, iso: null };
  const iso = `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}T${dtMatch[4]}:${dtMatch[5]}:${dtMatch[6]}Z`;
  return {
    allDay: false,
    dateYmd: `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}`,
    iso,
  };
}

function subtractOneDayYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) - 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Parses standard RFC 5545 VEVENT blocks from an uploaded `.ics` file.
 */
export function parseIcsEvents(icsContent: string): ParsedIcsEvent[] {
  // Unfold CRLF/LF continuation lines (RFC 5545 §3.1)
  const unfolded = icsContent.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const rawLines = unfolded.split(/\r\n|\r|\n/);

  const results: ParsedIcsEvent[] = [];
  let inEvent = false;
  let current: Record<string, { params: string; value: string }> = {};

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (trimmed === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {};
      continue;
    }
    if (trimmed === 'END:VEVENT') {
      if (inEvent) {
        const summary = unescapeIcsText(current.SUMMARY?.value ?? '').trim().slice(0, 160);
        const dtStartProp = current.DTSTART;
        if (summary && dtStartProp) {
          const isDateOnly = /VALUE=DATE/i.test(dtStartProp.params);
          const start = parseIcsDateValue(dtStartProp.value, isDateOnly);
          const dtEndProp = current.DTEND;
          const end = dtEndProp
            ? parseIcsDateValue(dtEndProp.value, /VALUE=DATE/i.test(dtEndProp.params))
            : null;

          if (start.allDay && start.dateYmd) {
            let inclusiveEnd = start.dateYmd;
            if (end?.dateYmd && end.dateYmd > start.dateYmd) {
              inclusiveEnd = subtractOneDayYmd(end.dateYmd);
            }
            results.push({
              title: summary,
              description: unescapeIcsText(current.DESCRIPTION?.value ?? '').slice(0, 2000),
              location: unescapeIcsText(current.LOCATION?.value ?? '').slice(0, 200),
              allDay: true,
              startDate: start.dateYmd,
              endDate: inclusiveEnd < start.dateYmd ? start.dateYmd : inclusiveEnd,
              startAtIso: null,
              endAtIso: null,
            });
          } else if (start.iso) {
            const endIso =
              end?.iso && end.iso > start.iso
                ? end.iso
                : new Date(new Date(start.iso).getTime() + 60 * 60 * 1000).toISOString();
            results.push({
              title: summary,
              description: unescapeIcsText(current.DESCRIPTION?.value ?? '').slice(0, 2000),
              location: unescapeIcsText(current.LOCATION?.value ?? '').slice(0, 200),
              allDay: false,
              startDate: null,
              endDate: null,
              startAtIso: start.iso,
              endAtIso: endIso,
            });
          }
        }
      }
      inEvent = false;
      if (results.length >= MAX_IMPORT_EVENTS) break;
      continue;
    }

    if (!inEvent) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const left = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    const semiIdx = left.indexOf(';');
    const propName = (semiIdx >= 0 ? left.slice(0, semiIdx) : left).trim().toUpperCase();
    const params = semiIdx >= 0 ? left.slice(semiIdx + 1) : '';
    current[propName] = { params, value };
  }

  return results;
}
