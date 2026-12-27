"use client";

import * as React from "react";
import { Building2 } from "lucide-react";
import { AmountDisplay, SectionHeader } from "@/components/shared";
import { Card, CardContent } from "@/components/ui/card";
import type { AdminDepartmentSummary } from "@/types";

export interface DepartmentOverviewSectionProps {
  departments: readonly AdminDepartmentSummary[];
}

export function DepartmentOverviewSection({
  departments,
}: DepartmentOverviewSectionProps) {
  return (
    <section
      aria-label="Department overview"
      data-testid="admin-department-overview"
      className="space-y-3"
    >
      <SectionHeader
        title="Department Overview"
        description="Departmental inflows and outflows contribute to the single shared counter; Net Cash Activity is not an independent cash balance."
      />

      <div className="grid gap-4 md:grid-cols-2">
        {departments.map((dept) => {
          const grossVolume = Math.max(
            dept.cashInTotalPaise + dept.expenseTotalPaise,
            1
          );
          const cashInRatioPct = Math.round(
            (dept.cashInTotalPaise / grossVolume) * 100
          );
          const expenseRatioPct = Math.max(0, 100 - cashInRatioPct);

          return (
            <Card key={dept.departmentId}>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-subtle)] text-[var(--primary)] shadow-[var(--shadow-raised-sm)]">
                      <Building2 className="size-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[var(--foreground)]">
                        {dept.departmentName}
                      </h3>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {dept.cashInCount + dept.expenseCount} current-day{" "}
                        {dept.cashInCount + dept.expenseCount === 1
                          ? "entry"
                          : "entries"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Proportional comparison bar (pure CSS, zero hydration warnings, accessible summary below) */}
                <div className="space-y-1.5">
                  <div
                    role="img"
                    aria-label={`${dept.departmentName} flow ratio: ${cashInRatioPct}% Cash In, ${expenseRatioPct}% Expenses`}
                    className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)] p-0.5 shadow-[var(--shadow-recessed-sm)]"
                  >
                    {dept.cashInTotalPaise > 0 ? (
                      <div
                        style={{ width: `${cashInRatioPct}%` }}
                        className="h-full rounded-l-full bg-[var(--primary)]"
                      />
                    ) : null}
                    {dept.expenseTotalPaise > 0 ? (
                      <div
                        style={{ width: `${expenseRatioPct}%` }}
                        className="h-full rounded-r-full bg-[var(--destructive)]"
                      />
                    ) : null}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-[12px] bg-[var(--surface)] p-3 shadow-[var(--shadow-recessed-sm)]">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                      Cash In Today
                    </p>
                    <AmountDisplay
                      paise={dept.cashInTotalPaise}
                      tone="positive"
                      size="md"
                      className="mt-1"
                    />
                    <p className="mt-0.5 text-xs text-[var(--foreground-secondary)]">
                      {dept.cashInCount}{" "}
                      {dept.cashInCount === 1 ? "collection" : "collections"}
                    </p>
                  </div>

                  <div className="rounded-[12px] bg-[var(--surface)] p-3 shadow-[var(--shadow-recessed-sm)]">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                      Expenses Today
                    </p>
                    <AmountDisplay
                      paise={dept.expenseTotalPaise}
                      tone="negative"
                      size="md"
                      className="mt-1"
                    />
                    <p className="mt-0.5 text-xs text-[var(--foreground-secondary)]">
                      {dept.expenseCount}{" "}
                      {dept.expenseCount === 1 ? "expense" : "expenses"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-[12px] border border-white/50 bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-[var(--foreground-secondary)]">
                    Net Cash Activity (not a wallet)
                  </span>
                  <AmountDisplay
                    paise={dept.netActivityPaise}
                    tone={
                      dept.netActivityPaise > 0
                        ? "positive"
                        : dept.netActivityPaise < 0
                          ? "negative"
                          : "default"
                    }
                    showPlus={dept.netActivityPaise > 0}
                    size="sm"
                  />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

