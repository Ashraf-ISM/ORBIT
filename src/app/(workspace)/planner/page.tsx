import type { Metadata } from 'next';
import { ModuleComingSoon } from '@/components/shared/module-coming-soon';

export const metadata: Metadata = { title: 'Planner' };

export default function PlannerPage() {
  return (
    <ModuleComingSoon
      title="Planner & Tasks"
      description="Organize daily responsibilities with Today, Upcoming, Kanban, Calendar, and recurring reminders."
      phase={2}
      plannedCapabilities={[
        'Today, Upcoming, Overdue, All & Completed task views',
        'Subtasks, priorities, tags, and recurring task rules',
        'Keyboard-accessible Kanban board with persistent ordering',
        'Time-zone-aware Month / Week / Day calendar & reminders',
      ]}
    />
  );
}
