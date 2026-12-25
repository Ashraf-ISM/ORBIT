'use client';

import * as React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  confirmTextRequired?: string;
  isLoading?: boolean;
  onConfirm: () => void | Promise<void>;
}

/**
 * Native <dialog> modal confirmation following Modern Web Guidance:
 * - Uses showModal() (native top-layer, inert backdrop, Esc & focus restoration)
 * - No redundant role="dialog" or aria-modal
 * - Focuses the safe Cancel action first on destructive confirmations
 * - Pointer-bounds fallback for light-dismiss where `closedby` is unsupported
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  confirmTextRequired,
  isLoading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = React.useRef(false);
  const titleId = React.useId();
  const descId = React.useId();
  const confirmInputId = React.useId();
  const [typedText, setTypedText] = React.useState('');

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setTypedText('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
    onOpenChange(false);
  };

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    );
  };

  const canConfirm =
    !confirmTextRequired || typedText.trim() === confirmTextRequired;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={handleClose}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isOutside(e);
      }}
      onPointerUp={(e) => {
        if (!isLoading && pressedOutsideRef.current && isOutside(e)) {
          dialogRef.current?.close();
        }
        pressedOutsideRef.current = false;
      }}
      className="m-auto w-[min(100%-2rem,28rem)] rounded-[20px] border border-border bg-surface-raised p-0 text-text-primary shadow-[var(--shadow-3)]"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {destructive ? (
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
            ) : null}
            <div>
              <h1 id={titleId} className="text-[1.125rem] font-semibold text-text-primary">
                {title}
              </h1>
              <p id={descId} className="mt-1.5 text-[0.875rem] text-text-secondary">
                {description}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close dialog"
            disabled={isLoading}
            onClick={() => dialogRef.current?.close()}
            className="-mt-1 -mr-1 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {confirmTextRequired ? (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor={confirmInputId}>
              Type <span className="font-mono font-semibold text-danger">{confirmTextRequired}</span> to confirm
            </Label>
            <Input
              id={confirmInputId}
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder={confirmTextRequired}
            />
          </div>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            autoFocus={destructive}
            disabled={isLoading}
            onClick={() => dialogRef.current?.close()}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            autoFocus={!destructive && !confirmTextRequired}
            disabled={!canConfirm}
            isLoading={isLoading}
            onClick={() => void onConfirm()}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
