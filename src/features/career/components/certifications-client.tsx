'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Award, ExternalLink, FileText, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import {
  createCertificationAction,
  deleteCertificationAction,
} from '@/features/career/server/actions';
import type { CertificationRow } from '@/features/career/server/queries';
import type { DocumentRow } from '@/features/vault/server/documents-queries';

export function CertificationsClient({
  items,
  availableDocuments,
  todayLocal,
}: {
  items: Array<{
    cert: CertificationRow;
    expiry: { state: 'no_expiry' | 'active' | 'expiring_soon' | 'expired'; daysRemaining: number | null };
    document: DocumentRow | null;
  }>;
  availableDocuments: DocumentRow[];
  todayLocal: string;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = React.useState(items.length === 0);
  const [name, setName] = React.useState('');
  const [issuer, setIssuer] = React.useState('');
  const [issuedOn, setIssuedOn] = React.useState(todayLocal);
  const [expiresOn, setExpiresOn] = React.useState('');
  const [credentialId, setCredentialId] = React.useState('');
  const [credentialUrl, setCredentialUrl] = React.useState('');
  const [documentId, setDocumentId] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<CertificationRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await createCertificationAction({
      name,
      issuer,
      issuedOn,
      expiresOn: expiresOn || null,
      credentialId: credentialId.trim() || null,
      credentialUrl: credentialUrl.trim() || null,
      documentId: documentId || null,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(
      expiresOn
        ? 'Certification saved with automatic 30-day expiry reminder.'
        : 'Certification saved.',
    );
    setName('');
    setIssuer('');
    setExpiresOn('');
    setCredentialId('');
    setCredentialUrl('');
    setDocumentId('');
    setShowCreate(false);
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteCertificationAction({ id: deleteTarget.id });
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Certification deleted.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <Button type="button" size="sm" onClick={() => setShowCreate((s) => !s)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {showCreate ? 'Hide form' : 'Add certification'}
        </Button>
      </div>

      {showCreate ? (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle>Add Certification</CardTitle>
            <CardDescription>
              Certifications with an expiry date automatically schedule an in-app renewal reminder
              30 days before expiry.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cert-name" requiredIndicator>
                  Certification name
                </Label>
                <Input
                  id="cert-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. AWS Solutions Architect Associate"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cert-issuer" requiredIndicator>
                  Issuing organization
                </Label>
                <Input
                  id="cert-issuer"
                  value={issuer}
                  onChange={(e) => setIssuer(e.target.value)}
                  placeholder="e.g. Amazon Web Services, Google Cloud"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cert-issued" requiredIndicator>
                  Issued date
                </Label>
                <Input
                  id="cert-issued"
                  type="date"
                  value={issuedOn}
                  onChange={(e) => setIssuedOn(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cert-exp">Expiry date (optional)</Label>
                <Input
                  id="cert-exp"
                  type="date"
                  value={expiresOn}
                  onChange={(e) => setExpiresOn(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cert-cid">Credential ID (optional)</Label>
                <Input
                  id="cert-cid"
                  value={credentialId}
                  onChange={(e) => setCredentialId(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cert-url">Verification URL (https://)</Label>
                <Input
                  id="cert-url"
                  type="url"
                  value={credentialUrl}
                  onChange={(e) => setCredentialUrl(e.target.value)}
                  placeholder="https://…"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cert-doc">Attach Vault certificate file (optional)</Label>
                <Select
                  id="cert-doc"
                  value={documentId}
                  onChange={(e) => setDocumentId(e.target.value)}
                >
                  <option value="">None</option>
                  {availableDocuments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.kind})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={saving}>
                  Save certification
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          icon={<Award className="h-6 w-6" />}
          title="No certifications recorded"
          description="Keep credentials, verification links, PDF copies, and renewal dates organized in one place."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map(({ cert, expiry, document }) => (
            <Card key={cert.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-[1rem]">{cert.name}</CardTitle>
                    <CardDescription className="mt-0.5">
                      {cert.issuer} · Issued {cert.issued_on}
                      {cert.expires_on ? ` · Expires ${cert.expires_on}` : ' · No expiry'}
                    </CardDescription>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Badge
                      variant={
                        expiry.state === 'expired'
                          ? 'danger'
                          : expiry.state === 'expiring_soon'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {expiry.state === 'expired'
                        ? 'Expired'
                        : expiry.state === 'expiring_soon'
                          ? `${expiry.daysRemaining}d left`
                          : expiry.state === 'no_expiry'
                            ? 'Lifetime'
                            : 'Active'}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${cert.name}`}
                      onClick={() => setDeleteTarget(cert)}
                      className="h-7 w-7 min-h-7 min-w-7 text-text-secondary hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]">
                <span className="text-text-secondary">
                  {cert.credential_id ? `ID: ${cert.credential_id}` : 'No credential ID'}
                </span>
                <div className="flex items-center gap-3">
                  {document ? (
                    <Link
                      href={`/vault/documents/${document.id}`}
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      View file
                    </Link>
                  ) : null}
                  {cert.credential_url ? (
                    <a
                      href={cert.credential_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      Verify <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? ''}"?`}
        description="Removes this certification record and any pending renewal reminder. Attached Vault files remain safe."
        confirmLabel="Delete certification"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
