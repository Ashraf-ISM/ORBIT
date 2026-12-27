'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  FileText,
  Folder,
  FolderPlus,
  Pin,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/shared/empty-state';
import { extractSearchSnippet } from '@/features/vault/domain/markdown';
import type { NoteFolderRow, NoteRow } from '@/features/vault/server/queries';
import {
  createNoteAction,
  createNoteFolderAction,
  deleteNoteFolderAction,
} from '@/features/vault/server/actions';
import { cn } from '@/lib/utils/cn';

function renderFolderTree(
  folders: NoteFolderRow[],
  parentId: string | null,
  depth: number,
  activeFolderId: string | undefined,
  onDelete: (id: string) => void,
): React.ReactNode {
  const children = folders.filter((f) => f.parent_id === parentId);
  if (children.length === 0) return null;

  return (
    <ul className={cn('space-y-1', depth > 0 && 'ml-3 border-l border-[var(--glass-border)] pl-2')}>
      {children.map((folder) => {
        const active = activeFolderId === folder.id;
        return (
          <li key={folder.id}>
            <div className="group flex items-center justify-between gap-1">
              <Link
                href={`/vault/notes?folder=${folder.id}`}
                className={cn(
                  'flex min-h-8 flex-1 items-center gap-2 truncate rounded-[10px] px-2.5 text-[0.8125rem] font-medium transition-all',
                  active
                    ? 'orbit-nav-active text-primary dark:text-white'
                    : 'text-text-secondary hover:bg-[var(--glass-bg-subtle)] hover:text-text-primary',
                )}
              >
                <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{folder.name}</span>
              </Link>
              <button
                type="button"
                aria-label={`Delete folder ${folder.name}`}
                onClick={() => onDelete(folder.id)}
                className="cursor-pointer rounded p-1 text-text-tertiary opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 focus-visible:opacity-100"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
            {renderFolderTree(folders, folder.id, depth + 1, activeFolderId, onDelete)}
          </li>
        );
      })}
    </ul>
  );
}

export function NotesWorkspaceClient({
  folders,
  notes,
  activeFolder,
  query,
  onlyFavorites,
  archived,
}: {
  folders: NoteFolderRow[];
  notes: NoteRow[];
  activeFolder?: string;
  query?: string;
  onlyFavorites: boolean;
  archived: boolean;
}) {
  const router = useRouter();
  const [creatingNote, setCreatingNote] = React.useState(false);
  const [newFolderName, setNewFolderName] = React.useState('');
  const [creatingFolder, setCreatingFolder] = React.useState(false);

  const handleCreateNote = async () => {
    setCreatingNote(true);
    const res = await createNoteAction({
      title: '',
      contentMd: '',
      folderId: activeFolder && activeFolder !== 'unfiled' ? activeFolder : null,
    });
    setCreatingNote(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    router.push(`/vault/notes/${res.data.id}`);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setCreatingFolder(true);
    const res = await createNoteFolderAction({
      name: newFolderName.trim(),
      parentId: activeFolder && activeFolder !== 'unfiled' ? activeFolder : null,
    });
    setCreatingFolder(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setNewFolderName('');
    toast.success('Folder created.');
    router.refresh();
  };

  const handleDeleteFolder = async (id: string) => {
    const res = await deleteNoteFolderAction({ id });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Folder deleted (notes moved to root).');
    router.push('/vault/notes');
    router.refresh();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Frosted Glass Folders Sidebar (Reference Image 3 Panel 6) */}
      <aside aria-label="Note folders" className="lg:col-span-4 xl:col-span-3">
        <div className="orbit-glass space-y-4 rounded-[18px] p-4">
          <Button
            type="button"
            disabled={creatingNote}
            onClick={() => void handleCreateNote()}
            className="w-full"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{creatingNote ? 'Creating…' : 'New note'}</span>
          </Button>

          <nav className="space-y-1">
            <Link
              href="/vault/notes"
              className={cn(
                'flex min-h-9 items-center justify-between gap-2 rounded-[11px] px-3 text-[0.875rem] font-medium transition-all',
                !activeFolder && !onlyFavorites && !archived
                  ? 'orbit-nav-active text-primary dark:text-white'
                  : 'text-text-secondary hover:bg-[var(--glass-bg-subtle)] hover:text-text-primary',
              )}
            >
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4" aria-hidden="true" />
                All notes
              </span>
              {!activeFolder && !onlyFavorites && !archived ? (
                <span className="text-xs font-semibold tabular-nums opacity-85">{notes.length}</span>
              ) : null}
            </Link>
            <Link
              href="/vault/notes?favorites=1"
              className={cn(
                'flex min-h-9 items-center gap-2 rounded-[11px] px-3 text-[0.875rem] font-medium transition-all',
                onlyFavorites
                  ? 'orbit-nav-active text-primary dark:text-white'
                  : 'text-text-secondary hover:bg-[var(--glass-bg-subtle)] hover:text-text-primary',
              )}
            >
              <Star className="h-4 w-4" aria-hidden="true" />
              Favorites
            </Link>
            <Link
              href="/vault/notes?folder=unfiled"
              className={cn(
                'flex min-h-9 items-center gap-2 rounded-[11px] px-3 text-[0.875rem] font-medium transition-all',
                activeFolder === 'unfiled'
                  ? 'orbit-nav-active text-primary dark:text-white'
                  : 'text-text-secondary hover:bg-[var(--glass-bg-subtle)] hover:text-text-primary',
              )}
            >
              <Folder className="h-4 w-4" aria-hidden="true" />
              Unfiled
            </Link>
            <Link
              href="/vault/notes?archived=1"
              className={cn(
                'flex min-h-9 items-center gap-2 rounded-[11px] px-3 text-[0.875rem] font-medium transition-all',
                archived
                  ? 'orbit-nav-active text-primary dark:text-white'
                  : 'text-text-secondary hover:bg-[var(--glass-bg-subtle)] hover:text-text-primary',
              )}
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              Archive
            </Link>
          </nav>

          <div className="space-y-2 border-t border-[var(--glass-border)] pt-3">
            <p className="px-2 text-[0.75rem] font-semibold uppercase tracking-wider text-text-tertiary">
              Folders (max 5 levels)
            </p>
            {folders.length === 0 ? (
              <p className="px-2 text-[0.75rem] text-text-tertiary">No folders yet.</p>
            ) : (
              renderFolderTree(folders, null, 0, activeFolder, (id) => void handleDeleteFolder(id))
            )}

            <form onSubmit={handleCreateFolder} className="flex gap-1.5 pt-1">
              <Input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={
                  activeFolder && activeFolder !== 'unfiled' ? 'New subfolder…' : 'New folder…'
                }
                aria-label="New folder name"
                className="min-h-9 h-9 text-[0.8125rem]"
              />
              <Button
                type="submit"
                variant="secondary"
                size="icon"
                disabled={creatingFolder || !newFolderName.trim()}
                aria-label="Create folder"
                className="h-9 w-9 min-h-9 min-w-9"
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          </div>
        </div>
      </aside>

      {/* Notes List */}
      <div className="space-y-4 lg:col-span-8 xl:col-span-9">
        <form method="get" action="/vault/notes" className="orbit-glass flex gap-2 rounded-[16px] p-2.5">
          {activeFolder ? <input type="hidden" name="folder" value={activeFolder} /> : null}
          {onlyFavorites ? <input type="hidden" name="favorites" value="1" /> : null}
          {archived ? <input type="hidden" name="archived" value="1" /> : null}
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
              aria-hidden="true"
            />
            <Input
              name="q"
              defaultValue={query ?? ''}
              placeholder="Search notes by title, content, or tag…"
              aria-label="Search notes"
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>

        {notes.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title={query ? 'No matching notes' : archived ? 'Archive is empty' : 'Start your knowledge vault'}
            description={
              query
                ? `No notes matched "${query}".`
                : 'Capture meeting summaries, study notes, and markdown checklists with lossless autosave and version history.'
            }
            action={
              !archived ? (
                <Button type="button" onClick={() => void handleCreateNote()}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create your first note
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2">
            {notes.map((n) => {
              const snippet = extractSearchSnippet(n.content_md, query ?? '', 140);
              return (
                <Link key={n.id} href={`/vault/notes/${n.id}`} className="group block">
                  <Card className="orbit-glass-hover h-full">
                    <CardContent className="flex h-full flex-col justify-between space-y-3 p-5">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate text-[0.9375rem] font-semibold text-text-primary transition-colors group-hover:text-primary">
                            {n.title || 'Untitled note'}
                          </h3>
                          <div className="flex shrink-0 items-center gap-1.5 text-text-tertiary">
                            {n.is_pinned ? (
                              <Pin className="h-3.5 w-3.5 text-primary" aria-label="Pinned" />
                            ) : null}
                            {n.is_favorite ? (
                              <Star
                                className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                                aria-label="Favorite"
                              />
                            ) : null}
                          </div>
                        </div>

                        <p className="line-clamp-3 text-[0.8125rem] leading-relaxed text-text-secondary">
                          {snippet || 'Empty note'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--glass-border)]/70 pt-2.5 text-[0.75rem] text-text-tertiary">
                        <div className="flex flex-wrap gap-1">
                          {n.tags.slice(0, 3).map((tag) => (
                            <Badge key={tag} variant="primary">
                              #{tag}
                            </Badge>
                          ))}
                        </div>
                        <span className="tabular-nums">
                          {new Date(n.updated_at).toLocaleDateString()}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
