/**
 * Lossless Markdown block & inline parser + checklist mutation helpers (D-013 spike).
 * Canonical Markdown remains the single source of truth; rendering uses pure React nodes
 * (zero dangerouslySetInnerHTML, zero XSS surface).
 */

export type InlineToken =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'strong'; text: string }
  | { type: 'em'; text: string }
  | { type: 'strike'; text: string }
  | { type: 'link'; text: string; href: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; tokens: InlineToken[] }
  | { type: 'paragraph'; tokens: InlineToken[] }
  | { type: 'code_block'; lang: string; code: string }
  | { type: 'blockquote'; tokens: InlineToken[] }
  | { type: 'hr' }
  | { type: 'ul'; items: InlineToken[][] }
  | { type: 'ol'; items: InlineToken[][] }
  | { type: 'checklist'; items: Array<{ lineIndex: number; checked: boolean; tokens: InlineToken[] }> }
  | { type: 'table'; headers: InlineToken[][]; rows: InlineToken[][][] };

export function sanitizeMarkdownUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function parseInlineMarkdown(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern =
    /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(~~[^~\n]+~~)|(\[([^\]\n]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', text: input.slice(lastIndex, match.index) });
    }

    if (match[1]) {
      tokens.push({ type: 'code', text: match[1].slice(1, -1) });
    } else if (match[2]) {
      tokens.push({ type: 'strong', text: match[2].slice(2, -2) });
    } else if (match[3]) {
      tokens.push({ type: 'em', text: match[3].slice(1, -1) });
    } else if (match[4]) {
      tokens.push({ type: 'strike', text: match[4].slice(2, -2) });
    } else if (match[5] && match[6] && match[7]) {
      const safeHref = sanitizeMarkdownUrl(match[7]);
      if (safeHref) {
        tokens.push({ type: 'link', text: match[6], href: safeHref });
      } else {
        tokens.push({ type: 'text', text: match[6] });
      }
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: 'text', text: input.slice(lastIndex) });
  }

  return tokens;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code_block', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings H1..H4
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      blocks.push({ type: 'heading', level, tokens: parseInlineMarkdown(headingMatch[2]) });
      i += 1;
      continue;
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? '')) {
      const headers = splitTableRow(trimmed).map((h) => parseInlineMarkdown(h));
      const rows: InlineToken[][][] = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = (lines[i] ?? '').trim();
        if (!rowLine || !rowLine.includes('|')) break;
        rows.push(splitTableRow(rowLine).map((c) => parseInlineMarkdown(c)));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', tokens: parseInlineMarkdown(quoteLines.join(' ')) });
      continue;
    }

    // Checklist (- [ ] or - [x])
    if (/^[-*]\s+\[([ xX])\]\s*/.test(trimmed)) {
      const items: Array<{ lineIndex: number; checked: boolean; tokens: InlineToken[] }> = [];
      while (i < lines.length) {
        const cur = (lines[i] ?? '').trim();
        const m = /^[-*]\s+\[([ xX])\]\s*(.*)$/.exec(cur);
        if (!m) break;
        items.push({
          lineIndex: i,
          checked: (m[1] ?? ' ').toLowerCase() === 'x',
          tokens: parseInlineMarkdown(m[2] ?? ''),
        });
        i += 1;
      }
      blocks.push({ type: 'checklist', items });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length) {
        const cur = (lines[i] ?? '').trim();
        if (/^[-*]\s+\[([ xX])\]/.test(cur)) break;
        const m = /^[-*+]\s+(.*)$/.exec(cur);
        if (!m) break;
        items.push(parseInlineMarkdown(m[1] ?? ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length) {
        const cur = (lines[i] ?? '').trim();
        const m = /^\d+\.\s+(.*)$/.exec(cur);
        if (!m) break;
        items.push(parseInlineMarkdown(m[1] ?? ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (coalesce contiguous plain lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = (lines[i] ?? '').trim();
      if (
        !next ||
        next.startsWith('```') ||
        /^(#{1,4})\s+/.test(next) ||
        next.startsWith('>') ||
        /^[-*+]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ type: 'paragraph', tokens: parseInlineMarkdown(paraLines.join(' ')) });
  }

  return blocks;
}

/**
 * Toggles a checklist item (`- [ ]` <-> `- [x]`) at `lineIndex` while preserving all other text byte-for-byte.
 */
export function toggleChecklistItem(markdown: string, lineIndex: number): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const line = lines[lineIndex];
  if (line === undefined) return markdown;

  if (/^(\s*[-*]\s+\[)([ ])(\].*)$/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+\[)([ ])(\].*)$/, '$1x$3');
  } else if (/^(\s*[-*]\s+\[)([xX])(\].*)$/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+\[)([xX])(\].*)$/, '$1 $3');
  }
  return lines.join('\n');
}

export function extractSearchSnippet(text: string, query: string, maxLen = 160): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const q = query.trim().toLowerCase();
  if (!q) return cleaned.slice(0, maxLen);

  const idx = cleaned.toLowerCase().indexOf(q);
  if (idx < 0) return cleaned.slice(0, maxLen);

  const start = Math.max(0, idx - 45);
  const end = Math.min(cleaned.length, start + maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < cleaned.length ? '…' : '';
  return `${prefix}${cleaned.slice(start, end)}${suffix}`;
}
