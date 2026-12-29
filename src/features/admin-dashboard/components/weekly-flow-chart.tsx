"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { ChartSwatch, ChartTooltip } from "@/components/shared";
import { Card, CardContent } from "@/components/ui/card";
import { formatBusinessDate } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import type { DailyCashFlow } from "@shared/types/balance";

const SERIES = [
  { key: "cashInPaise", label: "Cash in", color: "var(--chart-cash-in)", fillOpacity: 0.34 },
  { key: "expensePaise", label: "Expenses", color: "var(--chart-expense)", fillOpacity: 0.3 },
] as const;

const compactINR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1,
});
const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const TICK = { fill: "var(--foreground-secondary)", fontSize: 12 };

function DayTooltip({ active, payload }: Partial<TooltipContentProps>) {
  const day = payload?.[0]?.payload as DailyCashFlow | undefined;
  if (!active || !day) return null;
  return (
    <ChartTooltip
      title={formatBusinessDate(day.businessDate)}
      rows={
        day.hasRecords
          ? SERIES.map((s) => ({ label: s.label, paise: day[s.key], color: s.color }))
          : []
      }
      note={day.hasRecords ? undefined : "No records"}
    />
  );
}

export function WeeklyFlowChart({ days }: { days: readonly DailyCashFlow[] }) {
  const gradientId = React.useId();
  const hasRecords = days.some((day) => day.hasRecords);

  return (
    <Card className="h-full" data-testid="admin-weekly-flow">
      <CardContent className="flex h-full flex-col gap-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <h2 className="text-base font-semibold text-[var(--foreground)]">Last 7 days</h2>
          <dl className="flex flex-wrap gap-x-7 gap-y-2">
            {SERIES.map((s) => (
              <div key={s.key}>
                <dt className="flex items-center gap-1.5 text-xs text-[var(--foreground-secondary)]">
                  <ChartSwatch color={s.color} />
                  {s.label}
                </dt>
                <dd className="tabular-nums-inr mt-0.5 text-lg font-semibold text-[var(--foreground)]">
                  {formatINR(days.reduce((sum, day) => sum + day[s.key], 0))}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {hasRecords ? (
          <div className="relative min-h-64 flex-1">
            {/* Absolute, so the chart fills the card without holding it open when it shrinks. */}
            <div className="absolute inset-0">
              <ResponsiveContainer
                width="100%"
                height="100%"
                initialDimension={{ width: 320, height: 256 }}
              >
                <AreaChart
                  data={[...days]}
                  margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
                  aria-label="Cash in and expenses for the last 7 days"
                >
                  <defs>
                    {SERIES.map((s) => (
                      <linearGradient
                        key={s.key}
                        id={`${gradientId}-${s.key}`}
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="0%" stopColor={s.color} stopOpacity={s.fillOpacity} />
                        <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--hairline)" />
                  <XAxis
                    dataKey="businessDate"
                    tickFormatter={(date: string) =>
                      weekday.format(new Date(`${date}T00:00:00Z`))
                    }
                    tick={TICK}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                    interval={0}
                    padding={{ left: 12, right: 12 }}
                  />
                  <YAxis
                    tickFormatter={(paise: number) => compactINR.format(paise / 100)}
                    tick={TICK}
                    tickLine={false}
                    axisLine={false}
                    width={52}
                    tickCount={5}
                  />
                  <Tooltip
                    content={<DayTooltip />}
                    cursor={{ stroke: "var(--border-strong)", strokeDasharray: "4 4" }}
                  />
                  {SERIES.map((s) => (
                    <Area
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.label}
                      stroke={s.color}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      fill={`url(#${gradientId}-${s.key})`}
                      dot={(dot) =>
                        (dot.payload as DailyCashFlow).hasRecords ? (
                          <circle
                            key={dot.key}
                            cx={dot.cx}
                            cy={dot.cy}
                            r={4}
                            fill={s.color}
                            stroke="var(--card)"
                            strokeWidth={2}
                          />
                        ) : (
                          <React.Fragment key={dot.key} />
                        )
                      }
                      activeDot={{ r: 6, fill: s.color, stroke: "var(--card)", strokeWidth: 3 }}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <p className="grid min-h-64 flex-1 place-items-center text-sm text-[var(--foreground-secondary)]">
            No cash recorded in the last 7 days
          </p>
        )}

        <table className="sr-only">
          <caption>Cash in and expenses by day</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              {SERIES.map((s) => (
                <th key={s.key} scope="col">{s.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.businessDate}>
                <th scope="row">{formatBusinessDate(day.businessDate)}</th>
                {day.hasRecords ? (
                  SERIES.map((s) => <td key={s.key}>{formatINR(day[s.key])}</td>)
                ) : (
                  <td colSpan={2}>No records</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
