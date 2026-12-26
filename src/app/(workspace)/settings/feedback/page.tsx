import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { listUserFeedback } from '@/features/feedback/server/queries';
import { FeedbackClient } from '@/features/feedback/components/feedback-client';

export const metadata: Metadata = {
  title: 'Feedback — Settings',
};

export default async function SettingsFeedbackPage() {
  await requireWorkspaceContext();
  const items = await listUserFeedback();
  return <FeedbackClient items={items} />;
}
