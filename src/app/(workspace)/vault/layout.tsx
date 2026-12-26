import { VAULT_SUB_NAV } from '@/config/navigation';
import { PageHeader } from '@/components/shared/page-header';
import { SubNavTabs } from '@/components/shared/sub-nav-tabs';

export default function VaultLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Vault"
        description="Your private knowledge workspace for Markdown notes, nested folders, and documents."
      />
      <SubNavTabs label="Vault sections" items={VAULT_SUB_NAV} />
      <div>{children}</div>
    </div>
  );
}
