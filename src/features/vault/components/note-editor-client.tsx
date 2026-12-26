'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Bold,
  CheckSquare,
  Code,
  Heading1,
  Heading2,
  History,
  Italic,
  Link2,
  List,
  Pin,
  RotateCcw,
  Star,
  Table,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MarkdownPreview } from '@/features/vault/components/markdown-preview';
import { toggleChecklistItem } from '@/features/vault/domain/markdown';
import type { NoteFolderRow, NoteRow, NoteVersionRow } from '@/features/vault/server/queries';
import {
  deleteNoteAction,
  restoreNoteVersionAction,
  saveNoteAction,
  updateNoteMetaAction,
  type SaveNoteResult,
} from '@/features/vault/server/actions';
import { cn } from '@/lib/utils/cn';

type EditorMode = 'write' | 'split' | 'preview';
type SaveState = 'saved' | 'dirty' | 'saving' | 'conflict' | 'error';

const TOOLBAR_SPECS = [
  { label: 'Heading 1', icon: Heading1, before: '# ', after: '', placeholder: 'Heading' },
  { label: 'Heading 2', icon: Heading2, before: '## ', after: '', placeholder: 'Section' },
  { label: 'Bold', icon: Bold, before: '**', after: '**', placeholder: 'bold text' },
  { label: 'Italic', icon: Italic, before: '*', after: '*', placeholder: 'italic' },
  { label: 'Inline code', icon: Code, before: '`', after: '`', placeholder: 'code' },
  { label: 'Bullet list', icon: List, before: '\n- ', after: '', placeholder: 'List item' },
  { label: 'Checklist', icon: CheckSquare, before: '\n- [ ] ', after: '', placeholder: 'Action item' },
  { label: 'Link', icon: Link2, before: '[', after: '](https://example.com)', placeholder: 'Link text' },
  {
    label: 'Table',
    icon: Table,
    before: '\n| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |\n',
    after: '',
    placeholder: '',
  },
] as const;

export function NoteEditorClient({
  note,
  versions,
  folders,
}: {
  note: NoteRow;
  versions: NoteVersionRow[];
  folders: NoteFolderRow[];
}) {
  const router = useRouter();
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const [title, setTitle] = React.useState(note.title);
  const [contentMd, setContentMd] = React.useState(note.content_md);
  const [tagsRaw, setTagsRaw] = React.useState(note.tags.join(', '));
  const [folderId, setFolderId] = React.useState(note.folder_id ?? '');
  const [isPinned, setIsPinned] = React.useState(note.is_pinned);
  const [isFavorite, setIsFavorite] = React.useState(note.is_favorite);
  const [isArchived, setIsArchived] = React.useState(note.archived_at !== null);
  const [revision, setRevision] = React.useState(note.revision);

  const [mode, setMode] = React.useState<EditorMode>('split');
  const [saveState, setSaveState] = React.useState<SaveState>('saved');
  const [conflictData, setConflictData] = React.useState<SaveNoteResult['serverNote'] | null>(null);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const [lastSaved, setLastSaved] = React.useState({
    title: note.title,
    contentMd: note.content_md,
    tagsRaw: note.tags.join(', '),
  });

  const isDirty =
    title !== lastSaved.title ||
    contentMd !== lastSaved.contentMd ||
    tagsRaw !== lastSaved.tagsRaw;

  const performSave = React.useCallback(
    async (
      nextTitle: string,
      nextContent: string,
      nextTagsRaw: string,
      expectedRev: number,
    ) => {
      setSaveState('saving');
      const tags = nextTagsRaw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      const res = await saveNoteAction({
        id: note.id,
        expectedRevision: expectedRev,
        title: nextTitle,
        contentMd: nextContent,
        tags,
      });

      if (!res.ok) {
        setSaveState('error');
        toast.error(res.error.message);
        return;
      }

      if (res.data.conflict && res.data.serverNote) {
        setSaveState('conflict');
        setConflictData(res.data.serverNote);
        return;
      }

      setRevision(res.data.revision);
      setLastSaved({ title: nextTitle, contentMd: nextContent, tagsRaw: nextTagsRaw });
      setSaveState('saved');
    },
    [note.id],
  );

  // Debounced 1-second autosave (VLT-02)
  React.useEffect(() => {
    if (!isDirty || saveState === 'conflict') return;

    const timer = window.setTimeout(() => {
      void performSave(title, contentMd, tagsRaw, revision);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [isDirty, title, contentMd, tagsRaw, revision, performSave, saveState]);

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      setContentMd((prev) => `${prev}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = contentMd.slice(start, end) || placeholder;
    const next = `${contentMd.slice(0, start)}${before}${selected}${after}${contentMd.slice(end)}`;
    setContentMd(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleMetaUpdate = async (patch: {
    folderId?: string | null;
    isPinned?: boolean;
    isFavorite?: boolean;
    archived?: boolean;
  }) => {
    const res = await updateNoteMetaAction({ id: note.id, ...patch });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    if (patch.folderId !== undefined) setFolderId(patch.folderId ?? '');
    if (patch.isPinned !== undefined) setIsPinned(patch.isPinned);
    if (patch.isFavorite !== undefined) setIsFavorite(patch.isFavorite);
    if (patch.archived !== undefined) setIsArchived(patch.archived);
    toast.success('Note updated.');
    router.refresh();
  };

  const handleRestoreVersion = async (v: NoteVersionRow) => {
    const res = await restoreNoteVersionAction({
      noteId: note.id,
      versionId: v.id,
      expectedRevision: revision,
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setTitle(res.data.title);
    setContentMd(res.data.content_md);
    setRevision(res.data.revision);
    setLastSaved({
      title: res.data.title,
      contentMd: res.data.content_md,
      tagsRaw,
    });
    setSaveState('saved');
    setHistoryOpen(false);
    toast.success(`Restored revision v${v.revision} as v${res.data.revision}.`);
    router.refresh();
  };

  const handleDelete = async () => {
    setDeleting(true);
    const res = await deleteNoteAction({ id: note.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Note deleted.');
    router.push('/vault/notes');
  };

  const effectiveSaveState: SaveState =
    saveState === 'conflict' || saveState === 'saving' || saveState === 'error'
      ? saveState
      : isDirty
        ? 'dirty'
        : 'saved';

  return (
    <div className="space-y-4">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/vault/notes"
          className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All notes
        </Link>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant={
              effectiveSaveState === 'saved'
                ? 'success'
                : effectiveSaveState === 'conflict' || effectiveSaveState === 'error'
                  ? 'danger'
                  : 'default'
            }
          >
            {effectiveSaveState === 'saved'
              ? `Saved · v${revision}`
              : effectiveSaveState === 'saving'
                ? 'Saving…'
                : effectiveSaveState === 'dirty'
                  ? 'Unsaved changes'
                  : effectiveSaveState === 'conflict'
                    ? 'Conflict detected'
                    : 'Save error'}
          </Badge>

          <Button
            type="button"
            variant={isPinned ? 'primary' : 'ghost'}
            size="icon"
            aria-label={isPinned ? 'Unpin note' : 'Pin note'}
            onClick={() => void handleMetaUpdate({ isPinned: !isPinned })}
          >
            <Pin className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant={isFavorite ? 'primary' : 'ghost'}
            size="icon"
            aria-label={isFavorite ? 'Remove favorite' : 'Mark favorite'}
            onClick={() => void handleMetaUpdate({ isFavorite: !isFavorite })}
          >
            <Star className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant={isArchived ? 'secondary' : 'ghost'}
            size="icon"
            aria-label={isArchived ? 'Unarchive note' : 'Archive note'}
            onClick={() => void handleMetaUpdate({ archived: !isArchived })}
          >
            <Archive className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant={historyOpen ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            <span>History ({versions.length})</span>
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="icon"
            aria-label="Delete note"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Optimistic Concurrency Conflict Banner (VLT-02 / R-16) */}
      {saveState === 'conflict' && conflictData ? (
        <Card className="border-danger bg-danger-soft/30">
          <CardContent className="space-y-3 p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-[0.9375rem] font-semibold text-text-primary">
                  This note was modified in another tab or device (server is at v{conflictData.revision}).
                </p>
                <p className="text-[0.8125rem] text-text-secondary">
                  Choose whether to load the latest server version or save your current edits as v
                  {conflictData.revision + 1}.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setTitle(conflictData.title);
                  setContentMd(conflictData.contentMd);
                  setRevision(conflictData.revision);
                  setLastSaved({
                    title: conflictData.title,
                    contentMd: conflictData.contentMd,
                    tagsRaw,
                  });
                  setConflictData(null);
                  setSaveState('saved');
                  toast.success('Loaded latest server version.');
                }}
              >
                Load server version (v{conflictData.revision})
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const targetRev = conflictData.revision;
                  setConflictData(null);
                  void performSave(title, contentMd, tagsRaw, targetRev);
                }}
              >
                Keep my edits &amp; save
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Metadata Row */}
      <div className="grid gap-3 md:grid-cols-3">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Untitled note"
          aria-label="Note title"
          className="text-[1.0625rem] font-semibold md:col-span-1"
        />
        <Select
          value={folderId}
          aria-label="Note folder"
          onChange={(e) => void handleMetaUpdate({ folderId: e.target.value || null })}
        >
          <option value="">Unfiled (root)</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </Select>
        <Input
          value={tagsRaw}
          onChange={(e) => setTagsRaw(e.target.value)}
          placeholder="Tags (comma-separated, e.g. learning, architecture)"
          aria-label="Note tags"
        />
      </div>

      {/* Editor Toolbar & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-border bg-surface p-2">
        <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Markdown formatting">
          {TOOLBAR_SPECS.map((btn) => {
            const Icon = btn.icon;
            return (
              <Button
                key={btn.label}
                type="button"
                variant="ghost"
                size="icon"
                title={btn.label}
                aria-label={btn.label}
                onClick={() => insertSnippet(btn.before, btn.after, btn.placeholder)}
                className="h-8 w-8 min-h-8 min-w-8"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </Button>
            );
          })}
        </div>

        <div className="inline-flex rounded-[8px] border border-border bg-surface-sunken p-0.5">
          {(['write', 'split', 'preview'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                'cursor-pointer rounded-[6px] px-2.5 py-1 text-[0.75rem] font-medium capitalize transition-colors',
                mode === m
                  ? 'bg-surface text-text-primary shadow-[var(--shadow-1)]'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Main Editor + Preview Surface */}
      <div className={cn('grid gap-4', mode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1')}>
        {mode !== 'preview' ? (
          <textarea
            ref={textareaRef}
            value={contentMd}
            onChange={(e) => setContentMd(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                void performSave(title, contentMd, tagsRaw, revision);
              } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
                e.preventDefault();
                insertSnippet('**', '**', 'bold');
              } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
                e.preventDefault();
                insertSnippet('*', '*', 'italic');
              }
            }}
            aria-label="Note markdown content"
            placeholder="Write in Markdown — headings, checklists (- [ ]), code blocks, and GFM tables round-trip losslessly…"
            className="min-h-[28rem] w-full resize-y rounded-[14px] border border-border bg-surface p-4 font-mono text-[0.875rem] leading-relaxed text-text-primary focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-primary/40"
          />
        ) : null}

        {mode !== 'write' ? (
          <div className="min-h-[28rem] rounded-[14px] border border-border bg-surface p-5">
            <MarkdownPreview
              markdown={contentMd}
              onToggleChecklist={(lineIdx) => {
                setContentMd((prev) => toggleChecklistItem(prev, lineIdx));
              }}
            />
          </div>
        ) : null}
      </div>

      {/* Version History Drawer (VLT-05) */}
      {historyOpen ? (
        <Card>
          <CardHeader>
            <CardTitle>Version History (Snapshots saved every ≥ 5 min, newest 50 kept)</CardTitle>
          </CardHeader>
          <CardContent>
            {versions.length === 0 ? (
              <p className="text-[0.8125rem] text-text-secondary">
                No previous snapshots yet. Snapshots are captured automatically when you edit a note.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {versions.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[0.875rem] font-medium text-text-primary">
                        v{v.revision} — {v.title || 'Untitled note'}
                      </p>
                      <p className="text-[0.75rem] text-text-secondary">
                        {new Date(v.created_at).toLocaleString()} · {v.content_md.length} chars
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleRestoreVersion(v)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Restore
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete note permanently?"
        description="This permanently removes the note and all saved revision snapshots."
        confirmLabel="Delete note"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
