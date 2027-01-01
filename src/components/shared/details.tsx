import * as React from "react";

/** Label and value rows. Rows without a value are left out. */
export function Details({ rows }: { rows: readonly (readonly [label: string, value: React.ReactNode])[] }) {
  return (
    <dl className="divide-y divide-[var(--hairline)] rounded-[14px] bg-[var(--surface-subtle)] px-4 py-1 text-sm shadow-[var(--shadow-recessed-sm)]">
      {rows
        .filter(([, value]) => value !== null && value !== undefined && value !== "")
        .map(([label, value]) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
            <dt className="text-[var(--foreground-secondary)]">{label}</dt>
            <dd className="ml-auto min-w-0 text-right font-medium break-words text-[var(--foreground)]">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
