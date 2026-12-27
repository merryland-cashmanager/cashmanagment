import * as React from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { AmountDisplay } from "@/components/shared";
import { Card, CardContent } from "@/components/ui/card";
import type { StaffPersonalSummary } from "@/types";

export interface PersonalSummaryCardsProps {
  summary: StaffPersonalSummary;
}

export function PersonalSummaryCards({ summary }: PersonalSummaryCardsProps) {
  return (
    <div
      className="grid gap-3 min-[360px]:grid-cols-2 sm:gap-4"
      aria-label="Personal current-day summaries"
    >
      {/* My Cash In Today */}
      <Card>
        <CardContent className="flex items-start justify-between gap-2.5 p-4 sm:p-5">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)] sm:text-xs">
              My Cash In Today
            </p>
            <AmountDisplay
              paise={summary.cashInTotalPaise}
              tone="positive"
              size="lg"
            />
            <p className="text-xs text-[var(--foreground-secondary)]">
              {summary.cashInCount}{" "}
              {summary.cashInCount === 1 ? "collection" : "collections"}
            </p>
          </div>
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[#1F6D47]/12 text-[var(--success)] shadow-[var(--shadow-raised-sm)] sm:size-10">
            <ArrowDownLeft className="size-4.5 sm:size-5" aria-hidden="true" />
          </div>
        </CardContent>
      </Card>

      {/* My Expenses Today */}
      <Card>
        <CardContent className="flex items-start justify-between gap-2.5 p-4 sm:p-5">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)] sm:text-xs">
              My Expenses Today
            </p>
            <AmountDisplay
              paise={summary.expenseTotalPaise}
              tone="negative"
              size="lg"
            />
            <p className="text-xs text-[var(--foreground-secondary)]">
              {summary.expenseCount}{" "}
              {summary.expenseCount === 1 ? "expense" : "expenses"}
            </p>
          </div>
          <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[#B64336]/12 text-[var(--destructive)] shadow-[var(--shadow-raised-sm)] sm:size-10">
            <ArrowUpRight className="size-4.5 sm:size-5" aria-hidden="true" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
