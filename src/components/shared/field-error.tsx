import * as React from 'react';
import { AlertCircle } from 'lucide-react';

/**
 * Accessible inline field error shown beneath an input when a Server Action
 * returns `fieldErrors` (pair with `aria-invalid` + `aria-describedby` on the input).
 */
export function FieldError({ id, messages }: { id: string; messages?: string[] }) {
  if (!messages || messages.length === 0) return null;
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 text-[0.8125rem] font-medium text-danger">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{messages[0]}</span>
    </p>
  );
}
