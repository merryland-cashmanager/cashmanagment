import * as React from "react";
import { formatINR } from "@shared/utils/money";

export interface ChartTooltipRow {
  label: string;
  paise: number;
  color?: string;
}

/** Raised card shown beside the pointer. */
export function ChartTooltip({
  title,
  rows,
  note,
}: {
  title: string;
  rows: readonly ChartTooltipRow[];
  note?: string;
}) {
  return (
    <div className="min-w-44 rounded-[14px] bg-[var(--popover)] px-3.5 py-3 text-xs shadow-[var(--shadow-chart-tip)]">
      <p className="font-semibold text-[var(--foreground)]">{title}</p>
      {rows.length > 0 ? (
        <dl className="mt-2 space-y-1.5">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-5">
              <dt className="flex items-center gap-1.5 text-[var(--foreground-secondary)]">
                {row.color ? <ChartSwatch color={row.color} /> : null}
                {row.label}
              </dt>
              <dd className="tabular-nums-inr font-semibold text-[var(--foreground)]">
                {formatINR(row.paise)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {note ? <p className="mt-1.5 text-[var(--foreground-secondary)]">{note}</p> : null}
    </div>
  );
}

export function ChartSwatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="size-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}
