'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Plus, Sparkles, Trash2 } from 'lucide-react';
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
  SKILL_CATEGORY_LABELS,
  SKILL_LEVEL_LABELS,
} from '@/features/career/domain/progress';
import { SKILL_CATEGORIES } from '@/features/career/schemas';
import {
  createSkillAction,
  deleteSkillAction,
  deleteSkillLogAction,
  logSkillPracticeAction,
  updateSkillAction,
} from '@/features/career/server/actions';
import type { SkillWithLogs } from '@/features/career/server/queries';
import type { SkillCategory } from '@/types/database';

export function SkillsClient({
  skills,
  todayLocal,
}: {
  skills: SkillWithLogs[];
  todayLocal: string;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = React.useState(skills.length === 0);
  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState<SkillCategory>('technical');
  const [currentLevel, setCurrentLevel] = React.useState('2');
  const [targetLevel, setTargetLevel] = React.useState('4');
  const [notesMd, setNotesMd] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const [loggingSkillId, setLoggingSkillId] = React.useState<string | null>(null);
  const [logMinutes, setLogMinutes] = React.useState('45');
  const [logDate, setLogDate] = React.useState(todayLocal);
  const [logNote, setLogNote] = React.useState('');
  const [submittingLog, setSubmittingLog] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<SkillWithLogs | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await createSkillAction({
      name,
      category,
      currentLevel: Number(currentLevel),
      targetLevel: Number(targetLevel),
      notesMd,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Skill "${res.data.name}" added.`);
    setName('');
    setNotesMd('');
    setShowCreate(false);
    router.refresh();
  };

  const handleQuickLevelChange = async (item: SkillWithLogs, nextLevel: number) => {
    const res = await updateSkillAction({
      id: item.skill.id,
      name: item.skill.name,
      category: item.skill.category,
      currentLevel: nextLevel,
      targetLevel: item.skill.target_level,
      notesMd: item.skill.notes_md,
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Updated ${item.skill.name} to level ${nextLevel}/5.`);
    router.refresh();
  };

  const handleLogPractice = async (e: React.FormEvent, skillId: string) => {
    e.preventDefault();
    setSubmittingLog(true);
    const res = await logSkillPracticeAction({
      skillId,
      practicedOn: logDate,
      minutes: Number(logMinutes) || 30,
      note: logNote,
    });
    setSubmittingLog(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Practice session logged.');
    setLogNote('');
    setLoggingSkillId(null);
    router.refresh();
  };

  const handleDeleteLog = async (id: string) => {
    const res = await deleteSkillLogAction({ id });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Practice entry removed.');
    router.refresh();
  };

  const handleDeleteSkill = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteSkillAction({ id: deleteTarget.skill.id });
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Skill deleted.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <Button type="button" size="sm" onClick={() => setShowCreate((s) => !s)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {showCreate ? 'Hide form' : 'Add skill'}
        </Button>
      </div>

      {showCreate ? (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle>Add Skill</CardTitle>
            <CardDescription>
              Track proficiency on a 1–5 scale and log practice sessions. Last practiced updates
              automatically from your logs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sk-name" requiredIndicator>
                  Skill name
                </Label>
                <Input
                  id="sk-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. TypeScript, System Design, Public Speaking"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sk-cat">Category</Label>
                <Select
                  id="sk-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SkillCategory)}
                >
                  {SKILL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {SKILL_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sk-cur">Current proficiency (1–5)</Label>
                <Select
                  id="sk-cur"
                  value={currentLevel}
                  onChange={(e) => setCurrentLevel(e.target.value)}
                >
                  {[1, 2, 3, 4, 5].map((lv) => (
                    <option key={lv} value={lv}>
                      {SKILL_LEVEL_LABELS[lv]!.label} — {SKILL_LEVEL_LABELS[lv]!.descriptor}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sk-tgt">Target proficiency (1–5)</Label>
                <Select
                  id="sk-tgt"
                  value={targetLevel}
                  onChange={(e) => setTargetLevel(e.target.value)}
                >
                  {[1, 2, 3, 4, 5].map((lv) => (
                    <option key={lv} value={lv}>
                      {SKILL_LEVEL_LABELS[lv]!.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sk-notes">Learning notes (optional)</Label>
                <Textarea
                  id="sk-notes"
                  rows={2}
                  value={notesMd}
                  onChange={(e) => setNotesMd(e.target.value)}
                  placeholder="Resources, books, weak spots to focus on…"
                />
              </div>

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={saving}>
                  Save skill
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {skills.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No skills tracked yet"
          description="Add technical, domain, language, or soft skills and track deliberate practice hours."
          action={
            <Button type="button" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add first skill
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {skills.map((item) => {
            const levelMeta = SKILL_LEVEL_LABELS[item.skill.current_level];
            const isLogging = loggingSkillId === item.skill.id;
            return (
              <Card key={item.skill.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-[1rem]">{item.skill.name}</CardTitle>
                      <CardDescription className="mt-0.5">
                        {SKILL_CATEGORY_LABELS[item.skill.category]} ·{' '}
                        {levelMeta?.label ?? `Level ${item.skill.current_level}`} → Target{' '}
                        {item.skill.target_level}/5
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-1">
                      <Badge variant={item.gap === 0 ? 'success' : 'primary'}>
                        {item.skill.current_level}/{item.skill.target_level}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${item.skill.name}`}
                        onClick={() => setDeleteTarget(item)}
                        className="h-7 w-7 min-h-7 min-w-7 text-text-secondary hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${item.achievedPct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[0.75rem] text-text-secondary">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.totalMinutes30d} min (30d)
                      {item.skill.last_practiced_on
                        ? ` · Last practiced ${item.skill.last_practiced_on}`
                        : ' · Not logged yet'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <Select
                        aria-label={`Set current level for ${item.skill.name}`}
                        value={String(item.skill.current_level)}
                        onChange={(e) => void handleQuickLevelChange(item, Number(e.target.value))}
                        className="h-7 w-24 text-[0.75rem]"
                      >
                        {[1, 2, 3, 4, 5].map((lv) => (
                          <option key={lv} value={lv}>
                            Lvl {lv}
                          </option>
                        ))}
                      </Select>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setLoggingSkillId(isLogging ? null : item.skill.id)}
                      >
                        Log practice
                      </Button>
                    </div>
                  </div>

                  {isLogging ? (
                    <form
                      onSubmit={(e) => void handleLogPractice(e, item.skill.id)}
                      className="space-y-2 rounded-[10px] border border-border bg-surface-sunken/40 p-3"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          type="date"
                          aria-label="Practice date"
                          value={logDate}
                          onChange={(e) => setLogDate(e.target.value)}
                          required
                        />
                        <Input
                          type="number"
                          min={1}
                          max={1440}
                          aria-label="Practice minutes"
                          value={logMinutes}
                          onChange={(e) => setLogMinutes(e.target.value)}
                          placeholder="Minutes"
                          required
                        />
                      </div>
                      <Input
                        value={logNote}
                        onChange={(e) => setLogNote(e.target.value)}
                        placeholder="What did you practice? (optional)"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setLoggingSkillId(null)}
                        >
                          Cancel
                        </Button>
                        <Button type="submit" size="sm" isLoading={submittingLog}>
                          Save log
                        </Button>
                      </div>
                    </form>
                  ) : null}

                  {item.logs.length > 0 ? (
                    <ul className="divide-y divide-border/60 border-t border-border/60 pt-2 text-[0.75rem]">
                      {item.logs.slice(0, 3).map((l) => (
                        <li key={l.id} className="flex items-center justify-between gap-2 py-1">
                          <span className="truncate text-text-secondary">
                            {l.practiced_on} · {l.minutes}m{l.note ? ` — ${l.note}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteLog(l.id)}
                            className="cursor-pointer text-text-tertiary hover:text-danger"
                            aria-label="Remove practice log"
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete skill "${deleteTarget?.skill.name ?? ''}"?`}
        description="Deletes this skill and its practice logs. Linked projects and goal milestones remain intact."
        confirmLabel="Delete skill"
        destructive
        isLoading={deleting}
        onConfirm={handleDeleteSkill}
      />
    </div>
  );
}
