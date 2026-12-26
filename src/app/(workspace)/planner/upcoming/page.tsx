import type { Metadata } from 'next';
import { Calendar } from 'lucide-react';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { formatLocalDateDisplay, todayLocal, type LocalDate } from '@/lib/dates';
import { getUpcomingPlannerData } from '@/features/planner/server/queries';
import { TaskListItem } from '@/features/planner/components/task-list-item';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Upcoming — Planner',
};

export default async function PlannerUpcomingPage() {
  const ctx = await requireWorkspaceContext();
  const tz = ctx.profile.timezone || 'Asia/Kolkata';
  const today = todayLocal(tz);
  const data = await getUpcomingPlannerData(today, tz, 14);
  const activeDays = data.days.filter((d) => d.tasks.length > 0 || d.events.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-[0.875rem] text-text-secondary">
          Next 14 days ({data.start} to {data.end})
        </p>
      </div>

      {activeDays.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title="Nothing scheduled in the next 14 days"
          description="Assign due or scheduled dates to tasks, or add events on your Calendar to see them grouped here."
        />
      ) : (
        <div className="space-y-6">
          {activeDays.map((day) => (
            <section key={day.date} className="space-y-2.5">
              <div className="flex items-center gap-2 border-b border-border/70 pb-1.5">
                <h2 className="text-[0.9375rem] font-semibold text-text-primary">
                  {formatLocalDateDisplay(day.date as LocalDate, ctx.profile.locale)}
                </h2>
                <Badge variant="default">
                  {day.tasks.length + day.events.length} items
                </Badge>
              </div>

              {day.events.map((ev) => (
                <div
                  key={ev.occurrenceKey}
                  className="flex items-center justify-between rounded-[10px] border border-primary/25 bg-primary-soft/35 px-3.5 py-2.5 text-[0.875rem]"
                >
                  <span className="font-medium text-text-primary">{ev.title}</span>
                  <Badge variant="primary">{ev.allDay ? 'All day' : 'Event'}</Badge>
                </div>
              ))}

              {day.tasks.map((task) => (
                <TaskListItem key={task.id} task={task} todayLocal={today} />
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
