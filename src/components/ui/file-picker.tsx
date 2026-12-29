"use client";

import * as React from "react";
import { Camera, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";

export interface FilePickerProps {
  id: string;
  name?: string;
  accept: string;
  hint: string;
  /** The chosen image, or null while nothing is attached. */
  selected: { previewUrl: string; fileName: string; detail?: string } | null;
  busy?: boolean;
  disabled?: boolean;
  onSelect: (file: File) => void;
  onRemove: () => void;
}

/** Attach one photo, with a preview. Replaces the browser's own file control. */
export function FilePicker({
  id,
  name,
  accept,
  hint,
  selected,
  busy = false,
  disabled = false,
  onSelect,
  onRemove,
}: FilePickerProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const open = () => inputRef.current?.click();

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[14px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed)]">
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="file"
        accept={accept}
        tabIndex={-1}
        disabled={disabled || busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onSelect(file);
          // Choosing the same file again must still fire a change.
          event.target.value = "";
        }}
        className="sr-only"
      />
      {selected ? (
        <>
          <div role="group" aria-label="Receipt preview" className="flex min-w-0 flex-1 basis-48 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selected.previewUrl}
              alt={`Selected receipt ${selected.fileName}`}
              className="size-16 shrink-0 rounded-[10px] border border-[var(--border)] object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[var(--foreground)]">{selected.fileName}</p>
              {selected.detail ? (
                <p className="text-xs text-[var(--foreground-secondary)]">{selected.detail}</p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" disabled={disabled || busy} onClick={open}>
              <RefreshCw aria-hidden="true" />
              <span>Replace</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => setConfirmOpen(true)}
              className="text-[var(--destructive)]"
            >
              <Trash2 aria-hidden="true" />
              <span>Remove receipt</span>
            </Button>
          </div>
          <ConfirmActionDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Remove this receipt photo?"
            description="The photo will be taken off this entry. You can attach it again before saving."
            confirmLabel="Remove photo"
            destructive
            onConfirm={onRemove}
          />
        </>
      ) : (
        <>
          <Button variant="secondary" size="sm" disabled={disabled || busy} onClick={open}>
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Camera aria-hidden="true" />}
            <span>{busy ? "Checking image..." : "Choose photo"}</span>
          </Button>
          <p className="min-w-0 flex-1 basis-40 text-xs text-[var(--foreground-secondary)]">{hint}</p>
        </>
      )}
    </div>
  );
}
