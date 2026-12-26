'use client';

import * as React from 'react';
import { Check } from 'lucide-react';
import {
  parseMarkdownBlocks,
  type InlineToken,
  type MarkdownBlock,
} from '@/features/vault/domain/markdown';
import { cn } from '@/lib/utils/cn';

function renderInline(tokens: InlineToken[], keyPrefix: string) {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case 'code':
        return (
          <code
            key={key}
            className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-[0.8125rem] text-text-primary"
          >
            {token.text}
          </code>
        );
      case 'strong':
        return (
          <strong key={key} className="font-semibold text-text-primary">
            {token.text}
          </strong>
        );
      case 'em':
        return (
          <em key={key} className="italic">
            {token.text}
          </em>
        );
      case 'strike':
        return (
          <del key={key} className="text-text-tertiary line-through">
            {token.text}
          </del>
        );
      case 'link':
        return (
          <a
            key={key}
            href={token.href}
            target={token.href.startsWith('/') ? undefined : '_blank'}
            rel={token.href.startsWith('/') ? undefined : 'noopener noreferrer'}
            className="font-medium text-primary underline underline-offset-2 hover:text-primary-hover"
          >
            {token.text}
          </a>
        );
      default:
        return <React.Fragment key={key}>{token.text}</React.Fragment>;
    }
  });
}

export function MarkdownPreview({
  markdown,
  onToggleChecklist,
}: {
  markdown: string;
  onToggleChecklist?: (lineIndex: number) => void;
}) {
  const blocks = React.useMemo(() => parseMarkdownBlocks(markdown), [markdown]);

  if (blocks.length === 0) {
    return (
      <p className="text-[0.875rem] italic text-text-tertiary">
        Nothing to preview yet. Start writing markdown on the left.
      </p>
    );
  }

  return (
    <div className="space-y-4 text-[0.9375rem] leading-relaxed text-text-primary">
      {blocks.map((block: MarkdownBlock, idx: number) => {
        const key = `b-${idx}`;
        switch (block.type) {
          case 'heading': {
            if (block.level === 1) {
              return (
                <h1 key={key} className="text-[1.5rem] font-semibold tracking-tight text-text-primary">
                  {renderInline(block.tokens, key)}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2 key={key} className="border-b border-border/60 pb-1 text-[1.25rem] font-semibold tracking-tight text-text-primary">
                  {renderInline(block.tokens, key)}
                </h2>
              );
            }
            if (block.level === 3) {
              return (
                <h3 key={key} className="text-[1.0625rem] font-semibold text-text-primary">
                  {renderInline(block.tokens, key)}
                </h3>
              );
            }
            return (
              <h4 key={key} className="text-[0.9375rem] font-semibold text-text-primary">
                {renderInline(block.tokens, key)}
              </h4>
            );
          }

          case 'paragraph':
            return (
              <p key={key} className="text-text-secondary">
                {renderInline(block.tokens, key)}
              </p>
            );

          case 'code_block':
            return (
              <pre
                key={key}
                className="overflow-x-auto rounded-[10px] border border-border bg-surface-sunken p-3.5 font-mono text-[0.8125rem] text-text-primary"
              >
                <code>{block.code}</code>
              </pre>
            );

          case 'blockquote':
            return (
              <blockquote
                key={key}
                className="border-l-3 border-primary/60 bg-surface-sunken/50 py-1.5 pl-4 pr-3 text-text-secondary"
              >
                {renderInline(block.tokens, key)}
              </blockquote>
            );

          case 'hr':
            return <hr key={key} className="border-border" />;

          case 'ul':
            return (
              <ul key={key} className="list-disc space-y-1.5 pl-6 text-text-secondary">
                {block.items.map((item, i) => (
                  <li key={`${key}-${i}`}>{renderInline(item, `${key}-${i}`)}</li>
                ))}
              </ul>
            );

          case 'ol':
            return (
              <ol key={key} className="list-decimal space-y-1.5 pl-6 text-text-secondary">
                {block.items.map((item, i) => (
                  <li key={`${key}-${i}`}>{renderInline(item, `${key}-${i}`)}</li>
                ))}
              </ol>
            );

          case 'checklist':
            return (
              <ul key={key} className="space-y-1.5">
                {block.items.map((item) => (
                  <li key={`${key}-${item.lineIndex}`} className="flex items-start gap-2.5">
                    <button
                      type="button"
                      disabled={!onToggleChecklist}
                      aria-pressed={item.checked}
                      aria-label={item.checked ? 'Uncheck item' : 'Check item'}
                      onClick={() => onToggleChecklist?.(item.lineIndex)}
                      className={cn(
                        'mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                        item.checked
                          ? 'border-success bg-success text-white'
                          : 'border-border-strong bg-surface',
                        onToggleChecklist ? 'cursor-pointer' : 'cursor-default',
                      )}
                    >
                      {item.checked ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                    </button>
                    <span
                      className={cn(
                        item.checked ? 'text-text-tertiary line-through' : 'text-text-secondary',
                      )}
                    >
                      {renderInline(item.tokens, `${key}-c-${item.lineIndex}`)}
                    </span>
                  </li>
                ))}
              </ul>
            );

          case 'table':
            return (
              <div key={key} className="overflow-x-auto rounded-[10px] border border-border">
                <table className="w-full border-collapse text-left text-[0.875rem]">
                  <thead className="bg-surface-sunken">
                    <tr>
                      {block.headers.map((header, hi) => (
                        <th
                          key={`${key}-h-${hi}`}
                          className="border-b border-border px-3 py-2 font-semibold text-text-primary"
                        >
                          {renderInline(header, `${key}-h-${hi}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {block.rows.map((row, ri) => (
                      <tr key={`${key}-r-${ri}`}>
                        {row.map((cell, ci) => (
                          <td
                            key={`${key}-r-${ri}-c-${ci}`}
                            className="px-3 py-2 text-text-secondary"
                          >
                            {renderInline(cell, `${key}-r-${ri}-c-${ci}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}
