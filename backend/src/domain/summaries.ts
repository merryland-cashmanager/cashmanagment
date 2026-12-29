import type { AdminCategorySummary, AdminDepartmentSummary, AdminStaffSummary } from "@shared/types/admin-screens";
import type { Category, Department } from "@shared/types/catalog";
import type { StaffPersonalSummary } from "@shared/types/staff-screens";
import type { StaffSafeTransaction } from "@shared/types/transaction";
import { buildAvatarInitials, buildStaffDisplayLabel } from "@shared/utils/access-rules";
import type { UserRecord } from "../types/catalog";
import type { TransactionRecord } from "../types/ledger";

export const isEffective = (row: TransactionRecord) => row.entryRole !== "reversal" && !row.isSuperseded;

/** Amounts include reversals, which cancel what they correct. Counts include only entries that still stand. */
function totalsOf(rows: readonly TransactionRecord[]) {
  const totals = { cashInTotalPaise: 0, expenseTotalPaise: 0, cashInCount: 0, expenseCount: 0 };
  for (const row of rows) {
    if (row.type === "cash_in") {
      totals.cashInTotalPaise += row.amountPaise;
      if (isEffective(row)) totals.cashInCount += 1;
    } else if (row.type === "expense") {
      totals.expenseTotalPaise += row.amountPaise;
      if (isEffective(row)) totals.expenseCount += 1;
    }
  }
  return totals;
}

export function summariseDepartments(departments: readonly Department[], rows: readonly TransactionRecord[]): AdminDepartmentSummary[] {
  return departments
    .filter((department) => department.active)
    .map((department) => {
      const totals = totalsOf(rows.filter((row) => row.departmentId === department.id));
      return {
        departmentId: department.id, departmentCode: department.code, departmentName: department.name, ...totals,
        netActivityPaise: totals.cashInTotalPaise - totals.expenseTotalPaise,
      };
    });
}

export function summariseStaff(users: readonly UserRecord[], departments: readonly Department[], rows: readonly TransactionRecord[]): AdminStaffSummary[] {
  const byId = new Map(departments.map((department) => [department.id, department]));
  return users
    .filter((user) => user.role === "staff")
    .map((user) => {
      const own = rows.filter((row) => row.actorId === user.id);
      const department = byId.get(user.departmentId ?? "");
      return {
        userId: user.id, name: user.name, displayLabel: buildStaffDisplayLabel(user.name, department?.code ?? null),
        avatarInitials: buildAvatarInitials(user.name), departmentId: user.departmentId, departmentName: department?.name ?? "Unassigned",
        active: user.active, ...totalsOf(own),
        // Rows come newest first.
        lastTransactionAt: own.find((row) => isEffective(row) && (row.type === "cash_in" || row.type === "expense"))?.recordedAt ?? null,
      };
    });
}

export function summariseCategories(categories: readonly Category[], departments: readonly Department[], rows: readonly TransactionRecord[]): AdminCategorySummary[] {
  const names = new Map(departments.map((department) => [department.id, department.name]));
  return categories
    .filter((category) => category.active)
    .map((category) => {
      const own = rows.filter((row) => row.categoryId === category.id);
      return {
        categoryId: category.id, categoryName: category.name, departmentId: category.departmentId, departmentName: names.get(category.departmentId) ?? "",
        isProvisional: Boolean(category.isProvisional), supportsCashIn: category.allowedTransactionTypes.includes("cash_in"),
        supportsExpense: category.allowedTransactionTypes.includes("expense"), ...totalsOf(own),
        consolidatedSalesCount: own.filter(isEffective).reduce((sum, row) => sum + (row.salesCount ?? 0), 0),
      };
    });
}

export function summariseOwnEntries(entries: readonly StaffSafeTransaction[], businessDate: string): StaffPersonalSummary {
  const total = (type: StaffSafeTransaction["type"]) => entries.filter((entry) => entry.type === type);
  const sum = (rows: readonly StaffSafeTransaction[]) => rows.reduce((amount, row) => amount + row.amountPaise, 0);
  const cashIn = total("cash_in");
  const expenses = total("expense");
  return {
    businessDate, cashInTotalPaise: sum(cashIn), expenseTotalPaise: sum(expenses), transactionCount: entries.length,
    cashInCount: cashIn.length, expenseCount: expenses.length,
  };
}
