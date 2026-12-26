'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  CheckSquare,
  File,
  FileText,
  NotebookPen,
  Search,
  Sparkles,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  searchWorkspaceAction,
  semanticSearchAction,
  type WorkspaceSearchHit,
} from '@/features/search/server/actions';
import { cn } from '@/lib/utils/cn';

const ENTITY_META = {
  task: { label: 'Tasks', icon: CheckSquare },
  goal: { label: 'Goals', icon: Target },
  note: { label: 'Notes', icon: FileText },
  transaction: { label: 'Transactions', icon: Wallet },
  document: { label: 'Documents', icon: File },
  project: { label: 'Projects', icon: Briefcase },
  skill: { label: 'Skills', icon: Sparkles },
  journal: { label: 'Journal', icon: NotebookPen },
} as const;

interface DisplaySearchHit {
  entityType: WorkspaceSearchHit['entityType'];
  entityId: string;
  title: string;
  snippet: string;
  href: string;
  score?: number;
  matchedTerms?: string[];
}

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

  const [mode, setMode] = React.useState<'keyword' | 'semantic'>('keyword');
  const [query, setQuery] = React.useState('');
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [hits, setHits] = React.useState<DisplaySearchHit[]>([]);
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
      if (mode === 'semantic') {
        const res = await semanticSearchAction({ query: trimmed, includeArchived });
        if (cancelled) return;
        setLoading(false);
        if (res.ok) {
          setHits(res.data);
          setActiveIndex(0);
          setError(null);
        } else {
          setError(res.error.message);
        }
      } else {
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
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, includeArchived, open, mode]);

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
          placeholder={
            mode === 'semantic'
              ? 'Describe a concept (e.g. "salary tax filing" or "exam study plan")…'
              : 'Search tasks, goals, notes, documents, projects, skills, and transactions…'
          }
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

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-surface-sunken/60 px-4 py-2 text-[0.75rem] text-text-secondary">
        <div className="flex items-center gap-3">
          <div role="group" aria-label="Search mode" className="inline-flex rounded-[8px] border border-border bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setMode('keyword')}
              className={cn(
                'cursor-pointer rounded-[6px] px-2 py-0.5 text-[0.75rem] font-medium transition-colors',
                mode === 'keyword'
                  ? 'bg-primary-soft text-primary'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              Keyword
            </button>
            <button
              type="button"
              onClick={() => setMode('semantic')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-[6px] px-2 py-0.5 text-[0.75rem] font-medium transition-colors',
                mode === 'semantic'
                  ? 'bg-accent-ai-soft text-accent-ai'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Smart Match
            </button>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="h-3.5 w-3.5 accent-primary"
            />
            <span>Include archived</span>
          </label>
        </div>
        <span className="hidden sm:inline">↑↓ · Enter · Esc</span>
      </div>

      <div className="max-h-[55vh] overflow-y-auto p-2" role="listbox" aria-label="Search results">
        {loading ? (
          <p className="px-3 py-8 text-center text-[0.875rem] text-text-secondary">Searching…</p>
        ) : error ? (
          <p className="px-3 py-6 text-center text-[0.875rem] text-danger">{error}</p>
        ) : query.trim().length === 0 ? (
          <div className="px-3 py-8 text-center text-[0.875rem] text-text-secondary">
            {mode === 'semantic'
              ? 'Smart Match ranks Notes, Document summaries, Projects, and opted-in Journal entries by conceptual relevance.'
              : 'Type to search across tasks, goals, notes, documents, projects, skills, and transactions (plus journal if opted in).'}
          </div>
        ) : hits.length === 0 ? (
          <div className="px-3 py-8 text-center text-[0.875rem] text-text-secondary">
            No matching workspace items for &ldquo;{query.trim()}&rdquo;.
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
                        {typeof hit.score === 'number' ? (
                          <Badge variant="primary" className="shrink-0">
                            {Math.round(hit.score * 100)}% match
                          </Badge>
                        ) : null}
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
