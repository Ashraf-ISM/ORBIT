import type { Metadata } from 'next';
import { ModuleComingSoon } from '@/components/shared/module-coming-soon';

export const metadata: Metadata = { title: 'Growth' };

export default function GrowthPage() {
  return (
    <ModuleComingSoon
      title="Growth & Habits"
      description="Build consistency without punitive streaks and track short- and long-term goals."
      phase={2}
      plannedCapabilities={[
        'Daily, weekly-target & specific-weekday habit schedules',
        'Rest-day skips that never punish or break streaks',
        'Calendar heatmaps & neutral missed-day analysis',
        'Goals with milestones, progress modes & reflections',
      ]}
    />
  );
}
