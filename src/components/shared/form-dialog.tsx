"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface FormDialogProps {
  title: string;
  description?: string;
  submitLabel: string;
  destructive?: boolean;
  /** Something was typed, so closing asks first. */
  dirty?: boolean;
  /** Resolves to the problem, null once saved, or false when a field still needs fixing. */
  onSubmit: () => Promise<string | null | false>;
  onClose: () => void;
  children?: React.ReactNode;
}

/** A small form in a dialog: one save at a time, the problem beside the button, and nothing lost by a slip. */
export function FormDialog({ title, description, submitLabel, destructive, dirty = false, onSubmit, onClose, children }: FormDialogProps) {
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState("");
  const [asking, setAsking] = React.useState(false);
  const form = React.useRef<HTMLFormElement>(null);

  const close = () => {
    if (busy) return;
    if (dirty) setAsking(true);
    else onClose();
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    setBusy(true);
    setProblem("");
    const result = await onSubmit();
    setBusy(false);
    if (result === null) onClose();
    else if (result) setProblem(result);
  }

  // After the fields show their errors, go to the first one.
  React.useEffect(() => {
    if (!busy) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [busy]);

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      {/* Focus starts on the dialog, not its first field: that would open the phone keyboard over the form. */}
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement | null)?.focus();
        }}
        {...(description ? {} : { "aria-describedby": undefined })}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form ref={form} noValidate onSubmit={(event) => void submit(event)} className="mt-4">
          <fieldset disabled={busy} className="min-w-0 space-y-5">
            {children}
          </fieldset>
          {problem ? (
            <p role="alert" className="mt-4 text-sm font-medium break-words text-[var(--destructive)]">
              {problem}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="secondary" size="lg" disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" size="lg" variant={destructive ? "destructive" : "primary"} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              <span>{submitLabel}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      <ConfirmActionDialog open={asking} onOpenChange={setAsking} title="Close without saving?" description="What you typed will be lost." confirmLabel="Close" cancelLabel="Keep typing" destructive onConfirm={onClose} />
    </Dialog>
  );
}
