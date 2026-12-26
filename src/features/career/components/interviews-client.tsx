'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, ExternalLink, MessageSquare, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import {
  INTERVIEW_STAGE_LABELS,
  INTERVIEW_STAGE_ORDER,
} from '@/features/career/domain/progress';
import {
  createInterviewAction,
  deleteInterviewAction,
  updateInterviewStageAction,
} from '@/features/career/server/actions';
import type { InterviewRow } from '@/features/career/server/queries';
import type { InterviewStage } from '@/types/database';

export function InterviewsClient({
  interviews,
  todayLocal,
}: {
  interviews: InterviewRow[];
  todayLocal: string;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = React.useState(interviews.length === 0);
  const [stageFilter, setStageFilter] = React.useState<string>('all');

  const [company, setCompany] = React.useState('');
  const [roleTitle, setRoleTitle] = React.useState('');
  const [stage, setStage] = React.useState<InterviewStage>('applied');
  const [appliedOn, setAppliedOn] = React.useState(todayLocal);
  const [nextStepLocal, setNextStepLocal] = React.useState('');
  const [jobUrl, setJobUrl] = React.useState('');
  const [notesMd, setNotesMd] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<InterviewRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const visible =
    stageFilter === 'all' ? interviews : interviews.filter((i) => i.stage === stageFilter);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const nextStepAt = nextStepLocal ? new Date(nextStepLocal).toISOString() : null;
    const res = await createInterviewAction({
      company,
      roleTitle,
      stage,
      appliedOn,
      nextStepAt,
      jobUrl: jobUrl.trim() || null,
      notesMd,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(
      nextStepAt
        ? 'Interview saved and next step synced to your Planner calendar.'
        : 'Interview application saved.',
    );
    setCompany('');
    setRoleTitle('');
    setNextStepLocal('');
    setJobUrl('');
    setNotesMd('');
    setShowCreate(false);
    router.refresh();
  };

  const handleStageChange = async (id: string, nextStage: InterviewStage) => {
    const res = await updateInterviewStageAction({ id, stage: nextStage });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Stage updated to ${INTERVIEW_STAGE_LABELS[nextStage]}.`);
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteInterviewAction({ id: deleteTarget.id });
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Interview record deleted.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" size="sm" onClick={() => setShowCreate((s) => !s)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {showCreate ? 'Hide form' : 'Add application / interview'}
        </Button>

        <Select
          aria-label="Filter by interview stage"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="w-44"
        >
          <option value="all">All stages ({interviews.length})</option>
          {INTERVIEW_STAGE_ORDER.map((st) => (
            <option key={st} value={st}>
              {INTERVIEW_STAGE_LABELS[st]} ({interviews.filter((i) => i.stage === st).length})
            </option>
          ))}
        </Select>
      </div>

      {showCreate ? (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle>Track Interview / Application</CardTitle>
            <CardDescription>
              Any interview with a next-step date &amp; time automatically appears on your Planner
              Calendar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="iv-comp" requiredIndicator>
                  Company
                </Label>
                <Input
                  id="iv-comp"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="e.g. Razorpay, Google, Zerodha"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="iv-role" requiredIndicator>
                  Role title
                </Label>
                <Input
                  id="iv-role"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder="e.g. Frontend Engineer II"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="iv-stage">Current stage</Label>
                <Select
                  id="iv-stage"
                  value={stage}
                  onChange={(e) => setStage(e.target.value as InterviewStage)}
                >
                  {INTERVIEW_STAGE_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {INTERVIEW_STAGE_LABELS[st]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="iv-app">Applied date</Label>
                <Input
                  id="iv-app"
                  type="date"
                  value={appliedOn}
                  onChange={(e) => setAppliedOn(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="iv-next">Next step date &amp; time (optional)</Label>
                <Input
                  id="iv-next"
                  type="datetime-local"
                  value={nextStepLocal}
                  onChange={(e) => setNextStepLocal(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="iv-url">Job listing URL (https://)</Label>
                <Input
                  id="iv-url"
                  type="url"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  placeholder="https://…"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="iv-notes">Prep notes &amp; questions</Label>
                <Textarea
                  id="iv-notes"
                  rows={3}
                  value={notesMd}
                  onChange={(e) => setNotesMd(e.target.value)}
                  placeholder="Interviewer names, topics to revise, questions to ask…"
                />
              </div>

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={saving}>
                  Save record
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="No interview records in this stage"
          description="Log applications, interview rounds, prep notes, and upcoming next steps."
        />
      ) : (
        <div className="space-y-3">
          {visible.map((iv) => (
            <Card key={iv.id}>
              <CardContent className="space-y-3 pt-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[1rem] font-semibold text-text-primary">
                        {iv.company} — {iv.role_title}
                      </span>
                      <Badge
                        variant={
                          iv.stage === 'offer' || iv.stage === 'accepted'
                            ? 'success'
                            : iv.stage === 'rejected' || iv.stage === 'withdrawn'
                              ? 'default'
                              : 'primary'
                        }
                      >
                        {INTERVIEW_STAGE_LABELS[iv.stage]}
                      </Badge>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-[0.75rem] text-text-secondary">
                      <span>Applied {iv.applied_on}</span>
                      {iv.next_step_at ? (
                        <span className="inline-flex items-center gap-1 text-primary font-medium">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          Next step: {new Date(iv.next_step_at).toLocaleString()}
                        </span>
                      ) : null}
                      {iv.job_url ? (
                        <a
                          href={iv.job_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          Job link <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Select
                      aria-label={`Change stage for ${iv.company}`}
                      value={iv.stage}
                      onChange={(e) => void handleStageChange(iv.id, e.target.value as InterviewStage)}
                      className="h-8 w-36 text-[0.8125rem]"
                    >
                      {INTERVIEW_STAGE_ORDER.map((st) => (
                        <option key={st} value={st}>
                          {INTERVIEW_STAGE_LABELS[st]}
                        </option>
                      ))}
                    </Select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${iv.company}`}
                      onClick={() => setDeleteTarget(iv)}
                      className="h-8 w-8 min-h-8 min-w-8 text-text-secondary hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {iv.notes_md ? (
                  <p className="whitespace-pre-wrap rounded-[8px] bg-surface-sunken/50 px-3 py-2 text-[0.8125rem] text-text-secondary">
                    {iv.notes_md}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.company ?? ''}" application?`}
        description="Removes this interview record and its prep notes permanently."
        confirmLabel="Delete record"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
