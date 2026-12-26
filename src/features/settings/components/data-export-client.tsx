'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Download, PackageCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatBytes } from '@/features/vault/domain/files';
import type { ExportJobRow } from '@/features/vault/server/documents-queries';

export function DataExportClient({
  jobs,
  serverNowIso,
}: {
  jobs: ExportJobRow[];
  serverNowIso: string;
}) {
  const router = useRouter();
  const [generating, setGenerating] = React.useState(false);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch('/api/account/export', { method: 'POST' });
      const data = (await res.json()) as {
        jobId?: string;
        downloadUrl?: string;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? 'Failed to generate export archive.');
        return;
      }
      toast.success('Full personal data archive is ready to download.');
      router.refresh();
    } catch {
      toast.error('Network error while generating export archive.');
    } finally {
      setGenerating(false);
    }
  };

  const nowMs = new Date(serverNowIso).getTime();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[0.875rem] text-text-secondary">
          Generates a ZIP containing JSON records across all modules, Markdown copies of notes &amp;
          journal entries, and a Vault documents manifest. Rate-limited to 3 exports per hour.
        </p>
        <Button
          type="button"
          size="sm"
          isLoading={generating}
          loadingLabel="Packaging archive…"
          onClick={() => void handleGenerate()}
        >
          <PackageCheck className="h-4 w-4" aria-hidden="true" />
          Generate full export (.zip)
        </Button>
      </div>

      {jobs.length > 0 ? (
        <ul className="divide-y divide-border/70 rounded-[12px] border border-border px-3.5">
          {jobs.map((job) => {
            const expired = new Date(job.expires_at).getTime() <= nowMs;
            const canDownload = job.status === 'ready' && !expired;
            return (
              <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[0.875rem] font-medium text-text-primary">
                      Export {job.created_at.slice(0, 10)}
                    </span>
                    <Badge
                      variant={
                        job.status === 'ready' && !expired
                          ? 'success'
                          : job.status === 'failed'
                            ? 'danger'
                            : 'default'
                      }
                    >
                      {expired && job.status === 'ready' ? 'Expired' : job.status}
                    </Badge>
                    {job.file_size_bytes ? (
                      <span className="text-[0.75rem] text-text-tertiary">
                        {formatBytes(job.file_size_bytes)}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[0.75rem] text-text-secondary">
                    Created {new Date(job.created_at).toLocaleString()} · Expires{' '}
                    {new Date(job.expires_at).toLocaleString()}
                  </p>
                </div>

                {canDownload ? (
                  <a
                    href={`/api/account/export/${job.id}`}
                    className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download ZIP (15m link)
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
