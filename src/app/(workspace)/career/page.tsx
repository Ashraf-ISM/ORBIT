import type { Metadata } from 'next';
import { ModuleComingSoon } from '@/components/shared/module-coming-soon';

export const metadata: Metadata = { title: 'Career' };

export default function CareerPage() {
  return (
    <ModuleComingSoon
      title="Career & Skills"
      description="Track professional skills, projects, certifications, resumes, and interview pipelines."
      phase={4}
      plannedCapabilities={[
        'Skills with proficiency tracking (1–5) & practice logs',
        'Projects linked to tasks, milestones, skills & attachments',
        'Certifications with expiry reminders & resume storage',
        'Interview stage pipeline synced to your calendar',
      ]}
    />
  );
}
