import type { Metadata } from 'next';
import Link from 'next/link';
import {
  AlertTriangle,
  Award,
  Briefcase,
  Calendar,
  Download,
  FileText,
  GraduationCap,
  MessageSquare,
  Sparkles,
  Upload,
} from 'lucide-react';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { getCareerOverview } from '@/features/career/server/queries';
import {
  INTERVIEW_STAGE_LABELS,
  PROJECT_STATUS_LABELS,
  SKILL_LEVEL_LABELS,
} from '@/features/career/domain/progress';
import { formatBytes } from '@/features/vault/domain/files';
import { StatCard } from '@/components/shared/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Career & Skills',
};

export default async function CareerOverviewPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const overview = await getCareerOverview(today);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          tone="violet"
          label="Skills tracked"
          value={overview.skillsCount}
          helper={`${overview.practiceMinutes30d} min practiced in last 30d`}
          icon={<Sparkles className="h-4 w-4" />}
        />
        <StatCard
          tone="blue"
          label="Active projects"
          value={overview.activeProjects.length}
          helper={`${overview.portfolioProjects.length} portfolio · ${overview.totalProjectsCount} total`}
          icon={<Briefcase className="h-4 w-4" />}
        />
        <StatCard
          tone="emerald"
          label="Active interviews"
          value={overview.activeInterviewsCount}
          helper={`${overview.upcomingInterviews.length} scheduled next steps`}
          icon={<MessageSquare className="h-4 w-4" />}
        />
        <StatCard
          tone="rose"
          label="Certifications"
          value={overview.certificationsCount}
          helper={
            overview.expiringCerts.length > 0
              ? `${overview.expiringCerts.length} need renewal attention`
              : 'All credentials current'
          }
          icon={<Award className="h-4 w-4" />}
        />
      </div>

      {overview.expiringCerts.length > 0 ? (
        <Card className="border-warning/40 bg-warning/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base text-warning">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              Certification renewal alerts
            </CardTitle>
            <CardDescription>
              Credentials expiring within 30 days or already expired.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {overview.expiringCerts.map((item) => (
              <div
                key={item.cert.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border bg-surface px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-medium text-text-primary">{item.cert.name}</span>
                  <span className="ml-2 text-xs text-text-secondary">{item.cert.issuer}</span>
                </div>
                <Badge variant={item.expiry.state === 'expired' ? 'danger' : 'warning'}>
                  {item.expiry.state === 'expired'
                    ? `Expired ${item.cert.expires_on}`
                    : `${item.expiry.daysRemaining}d left (${item.cert.expires_on})`}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Active projects</CardTitle>
              <CardDescription>Progress computed from milestones, tasks, or manual %.</CardDescription>
            </div>
            <Link href="/career/projects" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {overview.activeProjects.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-border p-4 text-sm text-text-secondary">
                No active projects yet.{' '}
                <Link href="/career/projects" className="font-medium text-primary hover:underline">
                  Create your first project
                </Link>
                .
              </div>
            ) : (
              <div className="space-y-3">
                {overview.activeProjects.slice(0, 5).map(({ project, progress, skillNames }) => (
                  <Link
                    key={project.id}
                    href={`/career/projects/${project.id}`}
                    className="block rounded-[12px] border border-border p-3 transition-colors hover:bg-surface-sunken"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-text-primary">{project.name}</span>
                      <div className="flex items-center gap-1.5">
                        {project.is_portfolio ? <Badge variant="primary">Portfolio</Badge> : null}
                        <Badge variant="default">{PROJECT_STATUS_LABELS[project.status]}</Badge>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-text-secondary">
                      <span>{progress.label}</span>
                      <span className="tabular-nums font-medium">{progress.percent}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                    {skillNames.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {skillNames.slice(0, 4).map((s) => (
                          <span
                            key={s}
                            className="rounded-full bg-surface-sunken px-2 py-0.5 text-[11px] text-text-secondary"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Skills & recent practice</CardTitle>
              <CardDescription>Proficiency levels (1–5) and 30-day practice volume.</CardDescription>
            </div>
            <Link href="/career/skills" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              Manage skills
            </Link>
          </CardHeader>
          <CardContent>
            {overview.topSkills.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-border p-4 text-sm text-text-secondary">
                No skills tracked yet.{' '}
                <Link href="/career/skills" className="font-medium text-primary hover:underline">
                  Add a skill
                </Link>
                .
              </div>
            ) : (
              <div className="space-y-3">
                {overview.topSkills.map((item) => (
                  <div
                    key={item.skill.id}
                    className="rounded-[12px] border border-border p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-text-primary">{item.skill.name}</span>
                      <span className="text-xs text-text-secondary tabular-nums">
                        {item.skill.current_level}/{item.skill.target_level} (
                        {SKILL_LEVEL_LABELS[item.skill.current_level]?.label ?? item.skill.current_level})
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-text-secondary">
                      <span>{item.totalMinutes30d} min in 30d</span>
                      <span>
                        {item.skill.last_practiced_on
                          ? `Last practiced ${item.skill.last_practiced_on}`
                          : 'No sessions logged'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-text-tertiary" aria-hidden="true" />
                Upcoming interviews
              </CardTitle>
              <CardDescription>
                Scheduled next steps also appear on your{' '}
                <Link href="/planner/calendar" className="text-primary hover:underline">
                  Planner calendar
                </Link>
                .
              </CardDescription>
            </div>
            <Link
              href="/career/interviews"
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              Pipeline
            </Link>
          </CardHeader>
          <CardContent>
            {overview.upcomingInterviews.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-border p-4 text-sm text-text-secondary">
                No upcoming interview dates scheduled.{' '}
                <Link href="/career/interviews" className="font-medium text-primary hover:underline">
                  Track an application
                </Link>
                .
              </div>
            ) : (
              <div className="space-y-2.5">
                {overview.upcomingInterviews.map((iv) => (
                  <div
                    key={iv.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-text-primary">
                        {iv.company} — {iv.role_title}
                      </p>
                      <p className="text-xs text-text-secondary">
                        Next step: {iv.next_step_at ? new Date(iv.next_step_at).toLocaleString() : '—'}
                      </p>
                    </div>
                    <Badge variant="primary">{INTERVIEW_STAGE_LABELS[iv.stage]}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-text-tertiary" aria-hidden="true" />
                Resumes & CVs
              </CardTitle>
              <CardDescription>
                Private Vault documents tagged as resumes (signed 60-second downloads).
              </CardDescription>
            </div>
            <Link
              href="/vault/documents?kind=resume"
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Upload resume
            </Link>
          </CardHeader>
          <CardContent>
            {overview.resumes.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-border p-4 text-sm text-text-secondary">
                No resume versions uploaded yet. Upload a PDF or DOCX in{' '}
                <Link
                  href="/vault/documents?kind=resume"
                  className="font-medium text-primary hover:underline"
                >
                  Vault Documents
                </Link>{' '}
                and set kind to Resume.
              </div>
            ) : (
              <div className="space-y-2">
                {overview.resumes.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 rounded-[10px] border border-border px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/vault/documents/${doc.id}`}
                        className="block truncate text-sm font-medium text-text-primary hover:text-primary"
                      >
                        {doc.name}
                      </Link>
                      <p className="text-xs text-text-secondary">
                        {formatBytes(doc.size_bytes)} · Updated {doc.updated_at.slice(0, 10)}
                      </p>
                    </div>
                    <a
                      href={`/api/vault/documents/${doc.id}/download`}
                      className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </a>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-text-tertiary" aria-hidden="true" />
              Learning roadmap & career goals
            </CardTitle>
            <CardDescription>
              Active Learning and Career goals from Growth — milestones can link directly to Career skills.
            </CardDescription>
          </div>
          <Link href="/growth/goals" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            Open Growth goals
          </Link>
        </CardHeader>
        <CardContent>
          {overview.learningGoals.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-border p-4 text-sm text-text-secondary">
              No active Learning or Career goals yet.{' '}
              <Link href="/growth/goals" className="font-medium text-primary hover:underline">
                Create a learning goal in Growth
              </Link>
              .
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {overview.learningGoals.map((goal) => (
                <Link
                  key={goal.id}
                  href={`/growth/goals/${goal.id}`}
                  className="rounded-[12px] border border-border p-3 transition-colors hover:bg-surface-sunken"
                >
                  <p className="font-medium text-text-primary">{goal.title}</p>
                  <p className="mt-1 text-xs text-text-secondary">
                    {goal.target_date ? `Target ${goal.target_date}` : 'No target date'}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
