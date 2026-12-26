'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Columns2,
  Eye,
  Pencil,
  Save,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MarkdownPreview } from '@/features/vault/components/markdown-preview';
import { MOOD_OPTIONS } from '@/features/journal/domain/journal';
import {
  deleteJournalEntryAction,
  saveJournalEntryAction,
  toggleJournalFavoriteAction,
} from '@/features/journal/server/actions';
import type { JournalEntryRow } from '@/features/journal/server/queries';
import type { MoodLevel } from '@/types/database';
import { cn } from '@/lib/utils/cn';

type EditorViewMode = 'write' | 'split' | 'preview';

interface ConflictServerEntry {
  id: string;
  revision: number;
  title: string;
  content_md: string;
  entry_date: string;
  mood: MoodLevel | null;
  tags: string[];
  updated_at: string;
}

function parseTagsCsv(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ).slice(0, 20);
}

export function JournalEditorClient({ entry }: { entry: JournalEntryRow }) {
  const router = useRouter();
  const [entryDate, setEntryDate] = React.useState(entry.entry_date);
  const [title, setTitle] = React.useState(entry.title);
  const [contentMd, setContentMd] = React.useState(entry.content_md);
  const [mood, setMood] = React.useState<MoodLevel | null>(entry.mood);
  const [tagsRaw, setTagsRaw] = React.useState(entry.tags.join(', '));
  const [isFavorite, setIsFavorite] = React.useState(entry.is_favorite);
  const [revision, setRevision] = React.useState(entry.revision);

  const [viewMode, setViewMode] = React.useState<EditorViewMode>('split');
  const [saveState, setSaveState] = React.useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');
  const [conflictEntry, setConflictEntry] = React.useState<ConflictServerEntry | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const dirtyRef = React.useRef(false);
  const revisionRef = React.useRef(entry.revision);

  const performSave = React.useCallback(
    async (overrideRevision?: number) => {
      setSaveState('saving');
      const expectedRevision = overrideRevision ?? revisionRef.current;
      const res = await saveJournalEntryAction({
        id: entry.id,
        entryDate,
        title,
        contentMd,
        mood,
        tags: parseTagsCsv(tagsRaw),
        expectedRevision,
      });

      if (!res.ok) {
        setSaveState('error');
        toast.error(res.error.message);
        return;
      }

      if (res.data.conflict) {
        setSaveState('error');
        setConflictEntry(res.data.serverEntry);
        toast.error('This entry was edited in another session. Choose how to resolve the conflict.');
        return;
      }

      revisionRef.current = res.data.revision;
      setRevision(res.data.revision);
      dirtyRef.current = false;
      setConflictEntry(null);
      setSaveState('saved');
    },
    [entry.id, entryDate, title, contentMd, mood, tagsRaw],
  );

  // Debounced autosave (1000ms after edits when no unresolved conflict)
  React.useEffect(() => {
    if (!dirtyRef.current || conflictEntry) return;
    const timer = window.setTimeout(() => {
      void performSave();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [entryDate, title, contentMd, mood, tagsRaw, conflictEntry, performSave]);

  const markDirty = () => {
    dirtyRef.current = true;
    setSaveState('dirty');
  };

  const handleToggleFavorite = async () => {
    const next = !isFavorite;
    setIsFavorite(next);
    const res = await toggleJournalFavoriteAction({ id: entry.id, isFavorite: next });
    if (!res.ok) {
      setIsFavorite(!next);
      toast.error(res.error.message);
      return;
    }
    router.refresh();
  };

  const handleLoadServerVersion = () => {
    if (!conflictEntry) return;
    setEntryDate(conflictEntry.entry_date);
    setTitle(conflictEntry.title);
    setContentMd(conflictEntry.content_md);
    setMood(conflictEntry.mood);
    setTagsRaw(conflictEntry.tags.join(', '));
    revisionRef.current = conflictEntry.revision;
    setRevision(conflictEntry.revision);
    dirtyRef.current = false;
    setConflictEntry(null);
    setSaveState('saved');
    toast.success('Loaded latest server version.');
  };

  const handleOverwriteServer = async () => {
    if (!conflictEntry) return;
    await performSave(conflictEntry.revision);
  };

  const handleDelete = async () => {
    setDeleting(true);
    const res = await deleteJournalEntryAction({ id: entry.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Journal entry deleted.');
    router.push('/journal');
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/journal"
          className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to journal
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-text-secondary">
            {saveState === 'saving'
              ? 'Saving…'
              : saveState === 'dirty'
                ? 'Unsaved changes'
                : saveState === 'error'
                  ? 'Save paused'
                  : (
                    <span className="inline-flex items-center gap-1 text-success">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Saved (rev {revision})
                    </span>
                  )}
          </span>

          <div
            role="group"
            aria-label="Editor layout"
            className="inline-flex rounded-[10px] border border-border bg-surface-sunken p-0.5"
          >
            {(
              [
                { id: 'write', label: 'Write', icon: Pencil },
                { id: 'split', label: 'Split', icon: Columns2 },
                { id: 'preview', label: 'Preview', icon: Eye },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === id
                    ? 'bg-surface text-text-primary shadow-xs'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void performSave()}
            disabled={saveState === 'saving'}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleToggleFavorite}
            aria-label={isFavorite ? 'Remove from favorites' : 'Mark as favorite'}
          >
            <Star
              className={cn('h-4 w-4', isFavorite && 'fill-warning text-warning')}
              aria-hidden="true"
            />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmDelete(true)}
            aria-label="Delete journal entry"
            className="text-danger hover:text-danger"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {conflictEntry ? (
        <Card className="border-warning/50 bg-warning/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <div>
                <p className="font-medium text-text-primary">
                  Revision conflict detected (server is at revision {conflictEntry.revision})
                </p>
                <p className="text-xs text-text-secondary">
                  This journal entry changed in another tab or device. You can keep your edits or
                  reload the server version.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={handleLoadServerVersion}>
                Load server version
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={handleOverwriteServer}>
                Keep my edits
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="space-y-5 p-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="journal-title">Title (optional)</Label>
              <Input
                id="journal-title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  markDirty();
                }}
                placeholder={`Reflection for ${entryDate}`}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="journal-date">Entry date</Label>
              <Input
                id="journal-date"
                type="date"
                value={entryDate}
                onChange={(e) => {
                  setEntryDate(e.target.value);
                  markDirty();
                }}
              />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Mood (optional, neutral scale)</Label>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_OPTIONS.map((opt) => {
                  const selected = mood === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.description}
                      onClick={() => {
                        setMood(selected ? null : opt.value);
                        markDirty();
                      }}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        selected
                          ? 'border-primary bg-primary-soft text-primary'
                          : 'border-border bg-surface text-text-secondary hover:bg-surface-sunken hover:text-text-primary',
                      )}
                      aria-pressed={selected}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="journal-tags">Tags (comma-separated)</Label>
              <Input
                id="journal-tags"
                value={tagsRaw}
                onChange={(e) => {
                  setTagsRaw(e.target.value);
                  markDirty();
                }}
                placeholder="gratitude, weekly-reflection, health"
              />
            </div>
          </div>

          <div
            className={cn(
              'grid gap-4',
              viewMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1',
            )}
          >
            {viewMode !== 'preview' ? (
              <div className="space-y-1.5">
                <Label htmlFor="journal-body">Markdown content</Label>
                <Textarea
                  id="journal-body"
                  value={contentMd}
                  onChange={(e) => {
                    setContentMd(e.target.value);
                    markDirty();
                  }}
                  placeholder="Write freely in Markdown…"
                  className="min-h-[360px] font-mono text-sm leading-relaxed"
                />
              </div>
            ) : null}

            {viewMode !== 'write' ? (
              <div className="space-y-1.5">
                <Label>Preview</Label>
                <div className="min-h-[360px] rounded-[12px] border border-border bg-surface-sunken/40 p-4">
                  <MarkdownPreview markdown={contentMd} />
                </div>
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        onConfirm={handleDelete}
        title="Delete journal entry?"
        description="This permanently deletes this journal entry. Consider exporting your journal first if you want a personal backup."
        confirmLabel="Delete entry"
        destructive
        isLoading={deleting}
      />
    </div>
  );
}
