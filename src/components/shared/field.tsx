import * as React from "react";
import { Label } from "@/components/ui/label";

export interface FieldProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactElement<Record<string, unknown>>;
}

/** Label, one control, and its hint or error, wired together for screen readers. */
export function Field({ id, label, required, error, hint, children }: FieldProps) {
  const note = error || hint;
  return (
    <div className="space-y-2">
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {React.cloneElement(children, {
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": note ? `${id}-note` : undefined,
      })}
      {error ? (
        <p id={`${id}-note`} role="alert" className="text-xs font-medium text-[var(--destructive)]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="text-xs text-[var(--foreground-secondary)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
