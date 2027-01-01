"use client";

import * as React from "react";
import { formatTimeIST } from "@shared/utils/dates";
import type { AdminStaffSummary } from "@shared/types/admin-screens";
import { FlowSummaryCard } from "./flow-summary-card";

export interface StaffOverviewSectionProps {
  staffSummaries: readonly AdminStaffSummary[];
}

export function StaffOverviewSection({
  staffSummaries,
}: StaffOverviewSectionProps) {
  return (
    <FlowSummaryCard
      title="Staff today"
      testId="admin-staff-overview"
      rows={staffSummaries.map((staff) => ({
        id: staff.userId,
        name: staff.name,
        note: [
          staff.departmentName,
          `${staff.cashInCount + staff.expenseCount} entries`,
          staff.lastTransactionAt ? `last ${formatTimeIST(staff.lastTransactionAt)}` : null,
          staff.active ? "Active" : "Inactive",
        ]
          .filter(Boolean)
          .join(" · "),
        cashInPaise: staff.cashInTotalPaise,
        expensePaise: staff.expenseTotalPaise,
      }))}
    />
  );
}
