import type { Metadata } from 'next';
import { DesignWorkbench } from '@/components/shared/design-workbench';

export const metadata: Metadata = {
  title: 'Design System Workbench',
};

export default function DesignSystemPage() {
  return <DesignWorkbench />;
}
