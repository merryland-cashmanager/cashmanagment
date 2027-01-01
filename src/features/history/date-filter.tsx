"use client";

import * as React from "react";
import { Field } from "@/components/shared";
import { DatePicker, Tabs, TabsList, TabsTrigger } from "@/components/ui";
import type { HistoryDatePreset } from "@shared/types/history";

export interface DateRange {
  datePreset: HistoryDatePreset;
  fromDate: string;
  toDate: string;
}

export const LAST_WEEK: DateRange = { datePreset: "last_7_days", fromDate: "", toDate: "" };
export const isRangeReady = (range: DateRange) => range.datePreset !== "custom" || Boolean(range.fromDate && range.toDate);

const PRESETS: readonly (readonly [HistoryDatePreset, string])[] = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["last_7_days", "Last 7 days"],
  ["this_month", "This month"],
  ["custom", "Choose dates"],
];

export function DateFilter({ id, value, onChange }: { id: string; value: DateRange; onChange: (next: DateRange) => void }) {
  return (
    <div className="space-y-3">
      <Tabs filter value={value.datePreset} onValueChange={(preset) => onChange({ ...value, datePreset: preset as HistoryDatePreset })}>
        <TabsList aria-label="Dates">
          {PRESETS.map(([preset, label]) => (
            <TabsTrigger key={preset} value={preset}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {value.datePreset === "custom" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id={`${id}-from`} label="From">
            <DatePicker id={`${id}-from`} value={value.fromDate} onValueChange={(fromDate) => onChange({ ...value, fromDate })} />
          </Field>
          <Field id={`${id}-to`} label="To">
            <DatePicker id={`${id}-to`} value={value.toDate} onValueChange={(toDate) => onChange({ ...value, toDate })} />
          </Field>
        </div>
      ) : null}
    </div>
  );
}
