"use client";

import * as React from "react";
import { formatINR } from "@shared/utils/money";
import type { AdminDepartmentSummary } from "@shared/types/admin-screens";
import { FlowSummaryCard } from "./flow-summary-card";

export interface DepartmentOverviewSectionProps {
  departments: readonly AdminDepartmentSummary[];
}

export function DepartmentOverviewSection({
  departments,
}: DepartmentOverviewSectionProps) {
  return (
    <FlowSummaryCard
      title="Departments today"
      testId="admin-department-overview"
      rows={departments.map((dept) => ({
        id: dept.departmentId,
        name: dept.departmentName,
        note: `${dept.cashInCount + dept.expenseCount} entries · net ${formatINR(dept.netActivityPaise, { showPlus: true })}`,
        cashInPaise: dept.cashInTotalPaise,
        expensePaise: dept.expenseTotalPaise,
      }))}
    />
  );
}
