'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CheckSquare, FileText, Search, Target, Wallet, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { searchWorkspaceAction, type WorkspaceSearchHit } from '@/features/search/server/actions';
import { cn } from '@/lib/utils/cn';

const ENTITY_META = {
  task: { label: 'Tasks', icon: CheckSquare },
  goal: { label: 'Goals', icon: Target },
  note: { label: 'Notes', icon: FileText },
  transaction: { label: 'Transactions', icon: Wallet },
} as const;

export function GlobalSearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const [query, setQuery] = React.useState('');
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [hits, setHits] = React.useState<WorkspaceSearchHit[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [activeIndex, setActiveIndex] = React.useState(0);

  // Global Cmd/Ctrl + K shortcut
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      setTimeout(() => inputRef.current?.focus(), 20);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  React.useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 1) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      const res = await searchWorkspaceAction({ query: trimmed, includeArchived });
      if (cancelled) return;
      setLoading(false);
      if (res.ok) {
        setHits(res.data);
        setActiveIndex(0);
        setError(null);
      } else {
        setError(res.error.message);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, includeArchived, open]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (!value.trim()) {
      setHits([]);
      setError(null);
      setLoading(false);
    }
  };

  const navigateTo = (href: string) => {
    onOpenChange(false);
    setQuery('');
    router.push(href);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (hits.length > 0 ? (prev + 1) % hits.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (hits.length > 0 ? (prev - 1 + hits.length) % hits.length : 0));
    } else if (e.key === 'Enter' && hits[activeIndex]) {
      e.preventDefault();
      navigateTo(hits[activeIndex]!.href);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Global workspace search"
      onCancel={(e) => {
        e.preventDefault();
        onOpenChange(false);
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onOpenChange(false);
      }}
      className="m-auto w-[min(94vw,38rem)] rounded-[16px] border border-border bg-surface-raised p-0 text-text-primary shadow-[var(--shadow-3)] backdrop:bg-black/45"
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3" onKeyDown={handleKeyDown}>
        <Search className="h-4 w-4 shrink-0 text-text-tertiary" aria-hidden="true" />
        <Input
          ref={inputRef}
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          placeholder="Search tasks, goals, notes, and transactions…"
          aria-label="Search workspace"
          className="border-0 bg-transparent px-1 shadow-none focus-visible:outline-none"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close search"
          onClick={() => onOpenChange(false)}
          className="h-8 w-8 min-h-8 min-w-8"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex items-center justify-between border-b border-border/60 bg-surface-sunken/60 px-4 py-2 text-[0.75rem] text-text-secondary">
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
            className="h-3.5 w-3.5 accent-primary"
          />
          <span>Include archived notes &amp; goals</span>
        </label>
        <span className="hidden sm:inline">↑↓ to navigate · Enter to open · Esc to close</span>
      </div>

      <div className="max-h-[55vh] overflow-y-auto p-2" role="listbox" aria-label="Search results">
        {loading ? (
          <p className="px-3 py-8 text-center text-[0.875rem] text-text-secondary">Searching…</p>
        ) : error ? (
          <p className="px-3 py-6 text-center text-[0.875rem] text-danger">{error}</p>
        ) : query.trim().length === 0 ? (
          <div className="px-3 py-8 text-center text-[0.875rem] text-text-secondary">
            Type to search across your tasks, goals, Vault notes, and finance transactions.
          </div>
        ) : hits.length === 0 ? (
          <div className="px-3 py-8 text-center text-[0.875rem] text-text-secondary">
            No matching tasks, goals, notes, or transactions for &ldquo;{query.trim()}&rdquo;.
          </div>
        ) : (
          <ul className="space-y-1">
            {hits.map((hit, index) => {
              const meta = ENTITY_META[hit.entityType];
              const Icon = meta.icon;
              const selected = index === activeIndex;
              return (
                <li key={`${hit.entityType}-${hit.entityId}`} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => navigateTo(hit.href)}
                    className={cn(
                      'flex w-full cursor-pointer items-start gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors',
                      selected ? 'bg-primary-soft text-text-primary' : 'hover:bg-surface-sunken',
                    )}
                  >
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[0.875rem] font-medium text-text-primary">
                          {hit.title}
                        </span>
                        <Badge variant="default" className="shrink-0">
                          {meta.label}
                        </Badge>
                      </div>
                      {hit.snippet ? (
                        <p className="mt-0.5 truncate text-[0.8125rem] text-text-secondary">
                          {hit.snippet}
                        </p>
                      ) : null}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </dialog>
  );
}
