'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Briefcase, ExternalLink, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/shared/empty-state';
import { PROJECT_STATUS_LABELS } from '@/features/career/domain/progress';
import { PROJECT_STATUSES } from '@/features/career/schemas';
import { createProjectAction } from '@/features/career/server/actions';
import type { ProjectWithProgress } from '@/features/career/server/queries';
import type { ProjectProgressMode, ProjectStatus } from '@/types/database';

export function ProjectsClient({ projects }: { projects: ProjectWithProgress[] }) {
  const router = useRouter();
  const [showCreate, setShowCreate] = React.useState(projects.length === 0);
  const [portfolioOnly, setPortfolioOnly] = React.useState(false);

  const [name, setName] = React.useState('');
  const [descriptionMd, setDescriptionMd] = React.useState('');
  const [status, setStatus] = React.useState<ProjectStatus>('active');
  const [progressMode, setProgressMode] = React.useState<ProjectProgressMode>('milestones');
  const [targetDate, setTargetDate] = React.useState('');
  const [isPortfolio, setIsPortfolio] = React.useState(false);
  const [portfolioUrl, setPortfolioUrl] = React.useState('');
  const [repositoryUrl, setRepositoryUrl] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const visibleProjects = portfolioOnly
    ? projects.filter((p) => p.project.is_portfolio)
    : projects;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await createProjectAction({
      name,
      descriptionMd,
      status,
      startDate: null,
      targetDate: targetDate || null,
      progressMode,
      manualProgress: 0,
      isPortfolio,
      portfolioUrl: portfolioUrl.trim() || null,
      repositoryUrl: repositoryUrl.trim() || null,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Project "${res.data.name}" created.`);
    setShowCreate(false);
    router.push(`/career/projects/${res.data.id}`);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" size="sm" onClick={() => setShowCreate((s) => !s)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {showCreate ? 'Hide form' : 'New project'}
        </Button>

        <Switch
          id="proj-portfolio-only"
          label="Portfolio projects only"
          checked={portfolioOnly}
          onCheckedChange={setPortfolioOnly}
        />
      </div>

      {showCreate ? (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle>Create Career Project</CardTitle>
            <CardDescription>
              Link milestones, Planner tasks, skills, and Vault documents. Mark projects as
              portfolio records with HTTPS showcase &amp; repository links.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pr-name" requiredIndicator>
                  Project name
                </Label>
                <Input
                  id="pr-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Distributed Task Queue, Portfolio Site"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pr-status">Status</Label>
                <Select
                  id="pr-status"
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
                <Label htmlFor="pr-mode">Progress tracking</Label>
                <Select
                  id="pr-mode"
                  value={progressMode}
                  onChange={(e) => setProgressMode(e.target.value as ProjectProgressMode)}
                >
                  <option value="milestones">By milestones</option>
                  <option value="tasks">By linked Planner tasks</option>
                  <option value="manual">Manual percentage</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pr-target">Target date (optional)</Label>
                <Input
                  id="pr-target"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pr-desc">Description</Label>
                <Textarea
                  id="pr-desc"
                  rows={2}
                  value={descriptionMd}
                  onChange={(e) => setDescriptionMd(e.target.value)}
                  placeholder="Problem statement, architecture, impact…"
                />
              </div>

              <div className="sm:col-span-2">
                <Switch
                  id="pr-portfolio"
                  label="Include in Portfolio showcase"
                  checked={isPortfolio}
                  onCheckedChange={setIsPortfolio}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pr-purl">Live / Portfolio URL (https://)</Label>
                <Input
                  id="pr-purl"
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://…"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pr-rurl">Repository URL (https://)</Label>
                <Input
                  id="pr-rurl"
                  type="url"
                  value={repositoryUrl}
                  onChange={(e) => setRepositoryUrl(e.target.value)}
                  placeholder="https://github.com/…"
                />
              </div>

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={saving}>
                  Create project
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {visibleProjects.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="No projects match this view"
          description="Track engineering, academic, freelance, or portfolio projects with milestones, linked skills, and attachments."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleProjects.map(({ project, progress, skillNames }) => (
            <Card key={project.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/career/projects/${project.id}`}
                      className="block truncate text-[1rem] font-semibold text-text-primary hover:text-primary"
                    >
                      {project.name}
                    </Link>
                    <p className="mt-0.5 text-[0.75rem] text-text-secondary">
                      {progress.label}
                      {project.target_date ? ` · Target ${project.target_date}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {project.is_portfolio ? <Badge variant="primary">Portfolio</Badge> : null}
                    <Badge
                      variant={
                        project.status === 'completed'
                          ? 'success'
                          : project.status === 'active'
                            ? 'default'
                            : 'warning'
                      }
                    >
                      {PROJECT_STATUS_LABELS[project.status]}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>

                {skillNames.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {skillNames.slice(0, 5).map((sn) => (
                      <Badge key={sn} variant="default">
                        {sn}
                      </Badge>
                    ))}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[0.8125rem]">
                  <Link
                    href={`/career/projects/${project.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    Open workspace →
                  </Link>
                  <div className="flex items-center gap-3 text-[0.75rem]">
                    {project.portfolio_url ? (
                      <a
                        href={project.portfolio_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-text-secondary hover:text-primary"
                      >
                        Demo <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                    {project.repository_url ? (
                      <a
                        href={project.repository_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-text-secondary hover:text-primary"
                      >
                        Repo <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
