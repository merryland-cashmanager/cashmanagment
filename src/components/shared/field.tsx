import * as React from "react";
import { Label } from "@/components/ui/label";

export interface FieldProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  /** Shows how many letters of the control's limit are used. */
  counter?: boolean;
  children: React.ReactElement<Record<string, unknown>>;
}

/** Label, one control, and its hint or error, wired together for screen readers. */
export function Field({ id, label, required, error, hint, counter, children }: FieldProps) {
  const note = error || hint;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} required={required}>
          {label}
        </Label>
        {counter ? (
          <span className="tabular-nums-inr text-xs text-[var(--muted-foreground)]">
            {String(children.props.value ?? "").length}/{String(children.props.maxLength)}
          </span>
        ) : null}
      </div>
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
