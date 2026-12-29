import type { UserRecord } from "@backend/types/catalog";
import type { Category, Department } from "@shared/types/catalog";
import type { ReportFilterOptionItem } from "@shared/types/report";
import type { ReportEntry } from "../../types/report";

export function buildReportFilterOptions(params: {
  departments: readonly Department[];
  categories: readonly Category[];
  users: readonly UserRecord[];
  transactions: readonly ReportEntry[];
}): {
  departments: ReportFilterOptionItem[];
  categories: ReportFilterOptionItem[];
  staffMembers: ReportFilterOptionItem[];
} {
  const { departments, categories, users, transactions } = params;

  const deptMap = new Map<string, ReportFilterOptionItem>();
  for (const d of departments) {
    if (d.active || transactions.some((t) => t.departmentId === d.id)) {
      deptMap.set(d.id, {
        id: d.id,
        label: d.active ? d.name : `${d.name} (Inactive)`,
        active: d.active,
      });
    }
  }

  const catMap = new Map<string, ReportFilterOptionItem>();
  for (const c of categories) {
    if (c.active || transactions.some((t) => t.categoryId === c.id)) {
      catMap.set(c.id, {
        id: c.id,
        label: c.isProvisional
          ? `${c.name} (Provisional)`
          : c.active
            ? c.name
            : `${c.name} (Inactive)`,
        departmentId: c.departmentId,
        active: c.active,
        isProvisional: Boolean(c.isProvisional),
        allowedTransactionTypes: c.allowedTransactionTypes,
      });
    }
  }

  const staffMap = new Map<string, ReportFilterOptionItem>();
  for (const u of users) {
    if (u.role !== "staff") continue;
    if (u.active || transactions.some((t) => t.actorUserId === u.id)) {
      staffMap.set(u.id, {
        id: u.id,
        label: u.active ? u.name : `${u.name} (Inactive)`,
        departmentId: u.departmentId,
        historicalDepartmentIds: Array.from(new Set(transactions.flatMap(tx =>
          tx.actorUserId === u.id && tx.departmentId ? [tx.departmentId] : []
        ))),
        active: u.active,
      });
    }
  }
  // Include any historical staff actor IDs missing from current user directory
  for (const tx of transactions) {
    if (
      tx.categoryId &&
      (tx.type === "cash_in" || tx.type === "expense") &&
      !catMap.has(tx.categoryId)
    ) {
      catMap.set(tx.categoryId, {
        id: tx.categoryId,
        label: tx.categoryNameSnapshot
          ? `${tx.categoryNameSnapshot} (Historical)`
          : `Historical Category (${tx.categoryId})`,
        departmentId: tx.departmentId,
        active: false,
      });
    }
    if (
      (tx.type === "cash_in" || tx.type === "expense") &&
      !users.some(u => u.id === tx.actorUserId && u.role === "admin") &&
      !staffMap.has(tx.actorUserId)
    ) {
      staffMap.set(tx.actorUserId, {
        id: tx.actorUserId,
        label: tx.actorNameSnapshot
          ? `${tx.actorNameSnapshot} (Historical)`
          : `Historical Staff (${tx.actorUserId})`,
        departmentId: tx.departmentId,
        active: false,
      });
    }
  }

  return {
    departments: Array.from(deptMap.values()),
    categories: Array.from(catMap.values()),
    staffMembers: Array.from(staffMap.values()),
  };
}
