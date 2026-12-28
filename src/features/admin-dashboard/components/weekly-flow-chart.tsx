import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import type { DailyCashFlow } from "@/types";

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });

function Bar({ paise, peak, color }: { paise: number; peak: number; color: string }) {
  if (paise <= 0) return <span className="w-full max-w-6" />;
  return (
    <span
      className="w-full max-w-6 rounded-t-[4px]"
      style={{ height: `${Math.max((paise / peak) * 100, 2)}%`, backgroundColor: color }}
    />
  );
}

export function WeeklyFlowChart({ days }: { days: readonly DailyCashFlow[] }) {
  const [active, setActive] = React.useState(days.length - 1);
  const peak = Math.max(1, ...days.flatMap((d) => [d.cashInPaise, d.expensePaise]));
  const selected = days[active] ?? days[days.length - 1];

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-base font-semibold text-[var(--foreground)]">Last 7 days</h2>
          <ul className="flex gap-4 text-xs text-[var(--foreground-secondary)]">
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-[var(--chart-cash-in)]" />
              Cash in
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-[var(--chart-expense)]" />
              Expenses
            </li>
          </ul>
        </div>

        <p aria-live="polite" className="tabular-nums-inr text-sm text-[var(--foreground-secondary)]">
          <span className="font-semibold text-[var(--foreground)]">
            {formatBusinessDate(selected.businessDate)}
          </span>
          {selected.hasRecords
            ? ` · ${formatINR(selected.cashInPaise)} in · ${formatINR(selected.expensePaise)} spent`
            : " · No records"}
        </p>

        <div className="grid flex-1 grid-cols-7 gap-1">
          {days.map((day, index) => (
            <button
              key={day.businessDate}
              type="button"
              aria-pressed={index === active}
              aria-label={
                day.hasRecords
                  ? `${formatBusinessDate(day.businessDate)}: ${formatINR(day.cashInPaise)} cash in, ${formatINR(day.expensePaise)} expenses`
                  : `${formatBusinessDate(day.businessDate)}: no records`
              }
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onClick={() => setActive(index)}
              style={{ minWidth: 0 }}
              className="flex cursor-pointer flex-col items-stretch rounded-[10px] px-0.5 pt-2 pb-1.5 transition-colors aria-pressed:shadow-[var(--shadow-recessed-sm)]"
            >
              <span className="tabular-nums-inr h-5 text-center text-xs text-[var(--foreground-secondary)]">
                {day.cashInPaise > 0 ? compact.format(day.cashInPaise / 100) : ""}
              </span>
              <span className="flex min-h-36 flex-1 items-end justify-center gap-0.5 border-b border-[var(--border-strong)]/40">
                <Bar paise={day.cashInPaise} peak={peak} color="var(--chart-cash-in)" />
                <Bar paise={day.expensePaise} peak={peak} color="var(--chart-expense)" />
              </span>
              <span className="pt-1.5 text-center text-xs text-[var(--foreground-secondary)]">
                {weekday.format(new Date(`${day.businessDate}T00:00:00Z`))}
              </span>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
