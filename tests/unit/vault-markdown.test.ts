import { describe, expect, it } from 'vitest';
import {
  extractSearchSnippet,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  sanitizeMarkdownUrl,
  toggleChecklistItem,
} from '@/features/vault/domain/markdown';

describe('vault/domain/markdown (D-013 lossless markdown engine)', () => {
  it('parses headings, checklists, code blocks, lists, quotes, and GFM tables safely', () => {
    const md = [
      '# Sprint Plan',
      '',
      'Review **bold**, *italic*, `code`, and [Docs](https://example.com/docs).',
      '',
      '- [ ] Ship Phase 2',
      '- [x] Verify RLS',
      '',
      '| Module | Status |',
      '| --- | --- |',
      '| Planner | Active |',
      '',
      '```ts',
      'const x = 1;',
      '```',
      '',
      '> Keep it simple.',
    ].join('\n');

    const blocks = parseMarkdownBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual([
      'heading',
      'paragraph',
      'checklist',
      'table',
      'code_block',
      'blockquote',
    ]);
    const checklist = blocks[2];
    expect(checklist?.type === 'checklist' && checklist.items.map((i) => i.checked)).toEqual([false, true]);
  });

  it('blocks javascript: and data: URLs to prevent XSS', () => {
    expect(sanitizeMarkdownUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeMarkdownUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeMarkdownUrl('//evil.com/phish')).toBeNull();
    expect(sanitizeMarkdownUrl('https://orbit.app/docs')).toBe('https://orbit.app/docs');
    expect(sanitizeMarkdownUrl('/planner')).toBe('/planner');

    const inline = parseInlineMarkdown('[Click](javascript:alert(1))');
    expect(inline).toEqual([{ type: 'text', text: 'Click' }]);
  });

  it('toggles checklist items in-place without altering other markdown lines', () => {
    const src = '# List\n- [ ] First\n- [x] Second\nTrailing line';
    const toggled = toggleChecklistItem(src, 1);
    expect(toggled).toBe('# List\n- [x] First\n- [x] Second\nTrailing line');
    const toggledBack = toggleChecklistItem(toggled, 1);
    expect(toggledBack).toBe(src);
  });

  it('extracts contextual search snippets around matches', () => {
    const text = 'Alpha beta gamma delta epsilon quarterly budget review notes for December 2026.';
    const snippet = extractSearchSnippet(text, 'quarterly', 40);
    expect(snippet.toLowerCase()).toContain('quarterly');
  });
});
