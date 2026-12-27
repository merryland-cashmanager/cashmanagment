"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { AmountDisplay, SectionHeader, StatusBadge } from "@/components/shared";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { formatTimeIST } from "@/lib/dates";
import type { AdminStaffSummary } from "@/types";

export interface StaffOverviewSectionProps {
  staffSummaries: readonly AdminStaffSummary[];
}

export function StaffOverviewSection({
  staffSummaries,
}: StaffOverviewSectionProps) {
  return (
    <section
      aria-label="Staff overview"
      data-testid="admin-staff-overview"
      className="space-y-3"
    >
      <SectionHeader
        title="Staff Overview"
        description="Current-day collections and expenses recorded by each Staff account."
      />

      <div className="grid gap-4 md:grid-cols-2">
        {staffSummaries.map((staff) => (
          <Card key={staff.userId}>
            <CardContent className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar className="size-10 shrink-0">
                    <AvatarFallback>{staff.avatarInitials}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-[var(--foreground)]">
                      {staff.name}
                    </h3>
                    <p className="truncate text-xs text-[var(--foreground-secondary)]">
                      {staff.departmentName}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  status={staff.active ? "active" : "neutral"}
                  label={staff.active ? "Active" : "Inactive"}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[12px] bg-[var(--surface)] p-3 shadow-[var(--shadow-recessed-sm)]">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                    Cash In Today
                  </p>
                  <AmountDisplay
                    paise={staff.cashInTotalPaise}
                    tone="positive"
                    size="md"
                    className="mt-1"
                  />
                  <p className="mt-0.5 text-xs text-[var(--foreground-secondary)]">
                    {staff.cashInCount}{" "}
                    {staff.cashInCount === 1 ? "entry" : "entries"}
                  </p>
                </div>

                <div className="rounded-[12px] bg-[var(--surface)] p-3 shadow-[var(--shadow-recessed-sm)]">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                    Expenses Today
                  </p>
                  <AmountDisplay
                    paise={staff.expenseTotalPaise}
                    tone="negative"
                    size="md"
                    className="mt-1"
                  />
                  <p className="mt-0.5 text-xs text-[var(--foreground-secondary)]">
                    {staff.expenseCount}{" "}
                    {staff.expenseCount === 1 ? "entry" : "entries"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {staff.lastTransactionAt
                    ? `Last activity: ${formatTimeIST(staff.lastTransactionAt)} IST`
                    : "No activity recorded today"}
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
