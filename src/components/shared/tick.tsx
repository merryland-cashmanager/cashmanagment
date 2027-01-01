import { Checkbox } from "@/components/ui/checkbox";

interface TickProps {
  id: string;
  label: string;
  checked: boolean;
  error?: string;
  onChange: (checked: boolean) => void;
}

/** Something the person confirms about the real world, such as having counted the cash. */
export function Tick({ id, label, checked, error, onChange }: TickProps) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border border-white/60 bg-[var(--surface)] p-3.5 text-sm font-medium text-[var(--foreground)] shadow-[var(--shadow-raised-sm)]">
        <Checkbox id={id} checked={checked} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-note` : undefined} onCheckedChange={(next) => onChange(next === true)} />
        {label}
      </label>
      {error ? (
        <p id={`${id}-note`} role="alert" className="text-xs font-medium text-[var(--destructive)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
