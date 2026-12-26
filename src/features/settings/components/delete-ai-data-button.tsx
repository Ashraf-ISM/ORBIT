'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { deleteAllAiDataAction } from '@/features/ai/server/actions';

export function DeleteAiDataButton() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    const res = await deleteAllAiDataAction({});
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setOpen(false);
    toast.success(
      'All AI conversations, messages, proposals, insights, memories, and cached document summaries were permanently deleted.',
    );
    router.refresh();
  };

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
        Delete all AI data
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete all ORBIT AI data?"
        description="Permanently deletes all AI conversations, messages, action proposals, generated insights, memories, and cached document summaries/extracted text. Your actual Vault documents, transactions, tasks, notes, and journal entries remain untouched."
        confirmLabel="Delete all AI data"
        destructive
        isLoading={deleting}
        onConfirm={handleConfirm}
      />
    </>
  );
}
