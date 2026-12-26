'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Paperclip, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PROJECT_STATUS_LABELS } from '@/features/career/domain/progress';
import { PROJECT_STATUSES } from '@/features/career/schemas';
import {
  createProjectMilestoneAction,
  deleteProjectAction,
  deleteProjectMilestoneAction,
  linkTaskToProjectAction,
  toggleProjectMilestoneAction,
  toggleProjectSkillAction,
  updateProjectAction,
} from '@/features/career/server/actions';
import {
  attachDocumentAction,
  detachDocumentAction,
} from '@/features/vault/server/documents-actions';
import type { ProjectMilestoneRow, ProjectRow } from '@/features/career/server/queries';
import type { DocumentRow } from '@/features/vault/server/documents-queries';
import type { ProjectProgressMode, ProjectStatus } from '@/types/database';
import { cn } from '@/lib/utils/cn';

export function ProjectDetailClient({
  project,
  progress,
  milestones,
  linkedTasks,
  availableTasks,
  linkedSkillIds,
  allSkills,
  attachments,
  availableDocuments,
}: {
  project: ProjectRow;
  progress: { percent: number; label: string };
  milestones: ProjectMilestoneRow[];
  linkedTasks: Array<{ id: string; title: string; status: string; priority: string; due_date: string | null }>;
  availableTasks: Array<{ id: string; title: string; status: string }>;
  linkedSkillIds: string[];
  allSkills: Array<{ id: string; name: string; category: string }>;
  attachments: DocumentRow[];
  availableDocuments: DocumentRow[];
}) {
  const router = useRouter();
  const [name, setName] = React.useState(project.name);
  const [descriptionMd, setDescriptionMd] = React.useState(project.description_md);
  const [status, setStatus] = React.useState<ProjectStatus>(project.status);
  const [progressMode, setProgressMode] = React.useState<ProjectProgressMode>(project.progress_mode);
  const [manualProgress, setManualProgress] = React.useState(String(project.manual_progress));
  const [targetDate, setTargetDate] = React.useState(project.target_date ?? '');
  const [isPortfolio, setIsPortfolio] = React.useState(project.is_portfolio);
  const [portfolioUrl, setPortfolioUrl] = React.useState(project.portfolio_url ?? '');
  const [repositoryUrl, setRepositoryUrl] = React.useState(project.repository_url ?? '');
  const [saving, setSaving] = React.useState(false);

  const [msTitle, setMsTitle] = React.useState('');
  const [msDue, setMsDue] = React.useState('');
  const [addingMs, setAddingMs] = React.useState(false);

  const [taskToLink, setTaskToLink] = React.useState('');
  const [docToAttach, setDocToAttach] = React.useState('');
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const linkedSkillSet = new Set(linkedSkillIds);
  const attachedIds = new Set(attachments.map((a) => a.id));
  const attachableDocs = availableDocuments.filter((d) => !attachedIds.has(d.id));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateProjectAction({
      id: project.id,
      name,
      descriptionMd,
      status,
      startDate: project.start_date,
      targetDate: targetDate || null,
      completedOn: status === 'completed' ? (project.completed_on ?? new Date().toISOString().slice(0, 10)) : null,
      progressMode,
      manualProgress: Number(manualProgress) || 0,
      isPortfolio,
      portfolioUrl: portfolioUrl.trim() || null,
      repositoryUrl: repositoryUrl.trim() || null,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Project updated.');
    router.refresh();
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    setAddingMs(true);
    const res = await createProjectMilestoneAction({
      projectId: project.id,
      title: msTitle.trim(),
      dueDate: msDue || null,
    });
    setAddingMs(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setMsTitle('');
    setMsDue('');
    router.refresh();
  };

  const handleToggleMs = async (m: ProjectMilestoneRow) => {
    const res = await toggleProjectMilestoneAction({
      id: m.id,
      projectId: project.id,
      completed: m.completed_at === null,
    });
    if (!res.ok) toast.error(res.error.message);
    else router.refresh();
  };

  const handleDeleteMs = async (id: string) => {
    const res = await deleteProjectMilestoneAction({ id, projectId: project.id });
    if (!res.ok) toast.error(res.error.message);
    else router.refresh();
  };

  const handleToggleSkill = async (skillId: string) => {
    const res = await toggleProjectSkillAction({
      projectId: project.id,
      skillId,
      linked: !linkedSkillSet.has(skillId),
    });
    if (!res.ok) toast.error(res.error.message);
    else router.refresh();
  };

  const handleLinkTask = async () => {
    if (!taskToLink) return;
    const res = await linkTaskToProjectAction({
      projectId: project.id,
      taskId: taskToLink,
      linked: true,
    });
    if (!res.ok) toast.error(res.error.message);
    else {
      setTaskToLink('');
      router.refresh();
    }
  };

  const handleAttachDoc = async () => {
    if (!docToAttach) return;
    const res = await attachDocumentAction({
      target: 'project',
      targetId: project.id,
      documentId: docToAttach,
    });
    if (!res.ok) toast.error(res.error.message);
    else {
      toast.success('Document attached.');
      setDocToAttach('');
      router.refresh();
    }
  };

  const handleDetachDoc = async (documentId: string) => {
    const res = await detachDocumentAction({
      target: 'project',
      targetId: project.id,
      documentId,
    });
    if (!res.ok) toast.error(res.error.message);
    else router.refresh();
  };

  const handleDeleteProject = async () => {
    setDeleting(true);
    const res = await deleteProjectAction({ id: project.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      setDeleteOpen(false);
      return;
    }
    toast.success('Project deleted.');
    router.push('/career/projects');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/career/projects"
          className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Projects
        </Link>
        <Button type="button" variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Delete project
        </Button>
      </div>

      {/* Header Progress Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CardTitle className="text-[1.25rem]">{project.name}</CardTitle>
              <Badge variant="default">{PROJECT_STATUS_LABELS[project.status]}</Badge>
              {project.is_portfolio ? <Badge variant="primary">Portfolio</Badge> : null}
            </div>
            <span className="text-[0.875rem] font-semibold tabular-nums">
              {progress.percent}% ({progress.label})
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-sunken">
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress.percent}%` }} />
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Milestones */}
          <Card>
            <CardHeader>
              <CardTitle>Milestones ({milestones.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={(e) => void handleAddMilestone(e)} className="flex flex-wrap gap-2">
                <Input
                  value={msTitle}
                  onChange={(e) => setMsTitle(e.target.value)}
                  placeholder="Add milestone…"
                  className="min-w-[12rem] flex-1"
                  required
                />
                <Input
                  type="date"
                  value={msDue}
                  onChange={(e) => setMsDue(e.target.value)}
                  className="w-40"
                  aria-label="Milestone due date"
                />
                <Button type="submit" size="sm" isLoading={addingMs}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add
                </Button>
              </form>

              {milestones.length === 0 ? (
                <p className="text-[0.875rem] text-text-secondary">No milestones added yet.</p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {milestones.map((m) => {
                    const done = m.completed_at !== null;
                    return (
                      <li key={m.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleMs(m)}
                            aria-label={`Toggle milestone "${m.title}"`}
                            className={cn(
                              'flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border',
                              done
                                ? 'border-success bg-success text-white'
                                : 'border-border-strong bg-surface',
                            )}
                          >
                            {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                          </button>
                          <span
                            className={cn(
                              'truncate text-[0.875rem]',
                              done ? 'text-text-tertiary line-through' : 'font-medium text-text-primary',
                            )}
                          >
                            {m.title}
                          </span>
                          {m.due_date ? (
                            <span className="shrink-0 text-[0.75rem] text-text-tertiary">
                              Due {m.due_date}
                            </span>
                          ) : null}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Delete milestone"
                          onClick={() => void handleDeleteMs(m.id)}
                          className="h-7 w-7 min-h-7 min-w-7 text-text-tertiary hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Linked Planner Tasks */}
          <Card>
            <CardHeader>
              <CardTitle>Linked Planner Tasks ({linkedTasks.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {availableTasks.length > 0 ? (
                <div className="flex gap-2">
                  <Select
                    aria-label="Link an existing Planner task"
                    value={taskToLink}
                    onChange={(e) => setTaskToLink(e.target.value)}
                    className="flex-1"
                  >
                    <option value="">Link an open Planner task…</option>
                    {availableTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </Select>
                  <Button type="button" size="sm" variant="secondary" onClick={() => void handleLinkTask()}>
                    Link
                  </Button>
                </div>
              ) : null}

              {linkedTasks.length === 0 ? (
                <p className="text-[0.875rem] text-text-secondary">No Planner tasks linked yet.</p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {linkedTasks.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                      <Link
                        href={`/planner/tasks/${t.id}`}
                        className="truncate text-[0.875rem] font-medium text-text-primary hover:text-primary"
                      >
                        {t.title}
                      </Link>
                      <div className="flex items-center gap-2">
                        <Badge variant={t.status === 'done' ? 'success' : 'default'}>{t.status}</Badge>
                        <button
                          type="button"
                          onClick={() =>
                            void linkTaskToProjectAction({
                              projectId: project.id,
                              taskId: t.id,
                              linked: false,
                            }).then(() => router.refresh())
                          }
                          className="cursor-pointer text-[0.75rem] text-text-tertiary hover:text-danger"
                        >
                          Unlink
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Related Skills & Attachments */}
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Related Skills</CardTitle>
              </CardHeader>
              <CardContent>
                {allSkills.length === 0 ? (
                  <p className="text-[0.8125rem] text-text-secondary">
                    Add skills in Career → Skills to tag them here.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {allSkills.map((sk) => {
                      const active = linkedSkillSet.has(sk.id);
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          onClick={() => void handleToggleSkill(sk.id)}
                          className={cn(
                            'cursor-pointer rounded-full border px-2.5 py-1 text-[0.75rem] font-medium transition-colors',
                            active
                              ? 'border-primary bg-primary-soft text-primary'
                              : 'border-border bg-surface text-text-secondary hover:text-text-primary',
                          )}
                        >
                          {active ? '✓ ' : '+ '}
                          {sk.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Paperclip className="h-4 w-4 text-primary" aria-hidden="true" />
                  Attachments ({attachments.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {attachableDocs.length > 0 ? (
                  <div className="flex gap-2">
                    <Select
                      aria-label="Attach Vault document"
                      value={docToAttach}
                      onChange={(e) => setDocToAttach(e.target.value)}
                      className="flex-1"
                    >
                      <option value="">Attach Vault document…</option>
                      {attachableDocs.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </Select>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void handleAttachDoc()}>
                      Attach
                    </Button>
                  </div>
                ) : null}

                {attachments.length === 0 ? (
                  <p className="text-[0.8125rem] text-text-secondary">No documents attached.</p>
                ) : (
                  <ul className="divide-y divide-border/70 text-[0.8125rem]">
                    {attachments.map((doc) => (
                      <li key={doc.id} className="flex items-center justify-between gap-2 py-1.5">
                        <Link
                          href={`/vault/documents/${doc.id}`}
                          className="truncate font-medium text-primary hover:underline"
                        >
                          {doc.name}
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleDetachDoc(doc.id)}
                          className="cursor-pointer text-text-tertiary hover:text-danger"
                        >
                          Detach
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Settings Form */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Project Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="ep-name">Name</Label>
                <Input id="ep-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ep-status">Status</Label>
                <Select
                  id="ep-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                >
                  {PROJECT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {PROJECT_STATUS_LABELS[st]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ep-mode">Progress mode</Label>
                <Select
                  id="ep-mode"
                  value={progressMode}
                  onChange={(e) => setProgressMode(e.target.value as ProjectProgressMode)}
                >
                  <option value="milestones">Milestones</option>
                  <option value="tasks">Linked tasks</option>
                  <option value="manual">Manual %</option>
                </Select>
              </div>
              {progressMode === 'manual' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="ep-man">Manual progress (%)</Label>
                  <Input
                    id="ep-man"
                    type="number"
                    min={0}
                    max={100}
                    value={manualProgress}
                    onChange={(e) => setManualProgress(e.target.value)}
                  />
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="ep-date">Target date</Label>
                <Input
                  id="ep-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ep-desc">Notes / Summary</Label>
                <Textarea
                  id="ep-desc"
                  rows={3}
                  value={descriptionMd}
                  onChange={(e) => setDescriptionMd(e.target.value)}
                />
              </div>
              <Switch
                id="ep-port"
                label="Portfolio showcase"
                checked={isPortfolio}
                onCheckedChange={setIsPortfolio}
              />
              <div className="space-y-1.5">
                <Label htmlFor="ep-purl">Portfolio URL (https://)</Label>
                <Input
                  id="ep-purl"
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ep-rurl">Repository URL (https://)</Label>
                <Input
                  id="ep-rurl"
                  type="url"
                  value={repositoryUrl}
                  onChange={(e) => setRepositoryUrl(e.target.value)}
                />
              </div>
              <Button type="submit" isLoading={saving} className="w-full">
                <Save className="h-4 w-4" aria-hidden="true" />
                Save changes
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete "${project.name}"?`}
        description="Deletes this project and its milestones. Linked Planner tasks and Vault documents are kept."
        confirmLabel="Delete project"
        destructive
        isLoading={deleting}
        onConfirm={handleDeleteProject}
      />
    </div>
  );
}
