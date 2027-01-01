import type { UserRecord } from "@backend/types/catalog";
import type { Category, Department } from "@shared/types/catalog";
import type { ReportCategorySummary, ReportConfiguration, ReportDepartmentSummary, ReportStaffSummary } from "@shared/types/report";
import type { ReportEntry } from "../../types/report";
import type { Directory } from "./details";

/** Totals per department, category and person, from the filtered entries. */
export function buildBreakdowns(
  filteredEffective: ReadonlyArray<{ tx: ReportEntry }>,
  hasActiveFilters: boolean,
  configuration: ReportConfiguration,
  catalog: { departments: readonly Department[]; categories: readonly Category[]; users: readonly UserRecord[] },
  directory: Directory,
) {
  const { departmentId, categoryId, actorUserId, transactionType } = configuration.filters;
  const { departments, categories, users } = catalog;
  const { usersById, categoriesById, departmentsById } = directory;
  // 6. Build Department, Category, and Staff Summaries from filtered effective records
  // Include all matching catalog entries (plus any historical ones found in transactions)
  const deptIds = new Set<string>(
    departments
      .filter((d) => d.active && (departmentId === "all" || d.id === departmentId))
      .map((d) => d.id)
  );
  for (const { tx } of filteredEffective) {
    if (tx.departmentId) deptIds.add(tx.departmentId);
  }
  const departmentSummaries: ReportDepartmentSummary[] = Array.from(deptIds)
    .map((deptId) => {
      const dept = departmentsById.get(deptId);
      let dCashIn = 0;
      let dExp = 0;
      let dCashInCount = 0;
      let dExpCount = 0;
      for (const { tx } of filteredEffective) {
        if (tx.departmentId !== deptId) continue;
        if (tx.type === "cash_in") {
          dCashIn += tx.amountPaise;
          dCashInCount += 1;
        } else if (tx.type === "expense") {
          dExp += tx.amountPaise;
          dExpCount += 1;
        }
      }
      return {
        departmentId: deptId,
        departmentName: dept?.name ?? deptId,
        cashInTotalPaise: dCashIn,
        expenseTotalPaise: dExp,
        netActivityPaise: dCashIn - dExp,
        cashInCount: dCashInCount,
        expenseCount: dExpCount,
        totalCount: dCashInCount + dExpCount,
      };
    })
    .filter((d) => d.totalCount > 0 || !hasActiveFilters || departmentId === d.departmentId);

  const catIds = new Set<string>(
    categories
      .filter(
        (c) =>
          c.active &&
          (departmentId === "all" || c.departmentId === departmentId) &&
          (categoryId === "all" || c.id === categoryId)
      )
      .map((c) => c.id)
  );
  for (const { tx } of filteredEffective) {
    if (tx.categoryId) catIds.add(tx.categoryId);
  }

  const categorySummaries: ReportCategorySummary[] = Array.from(catIds)
    .map((catId) => {
      const cat = categoriesById.get(catId);
      const deptId = cat?.departmentId ?? "";
      const dept = deptId ? departmentsById.get(deptId) : undefined;
      let cCashIn = 0;
      let cExp = 0;
      let cCashInCount = 0;
      let cExpCount = 0;
      let cSalesCount = 0;
      for (const { tx } of filteredEffective) {
        if (tx.categoryId !== catId) continue;
        if (tx.type === "cash_in") {
          cCashIn += tx.amountPaise;
          cCashInCount += 1;
          if (
            tx.collectionMode === "consolidated" &&
            typeof tx.salesCount === "number"
          ) {
            cSalesCount += tx.salesCount;
          }
        } else if (tx.type === "expense") {
          cExp += tx.amountPaise;
          cExpCount += 1;
        }
      }

      const supportsIn = cat
        ? cat.allowedTransactionTypes.includes("cash_in")
        : cCashInCount > 0;
      const supportsExp = cat
        ? cat.allowedTransactionTypes.includes("expense")
        : cExpCount > 0;
      const classificationLabel =
        supportsIn && supportsExp
          ? "Cash In & Expense"
          : supportsIn
            ? "Cash In"
            : "Expense";

      return {
        categoryId: catId,
        categoryName: cat?.name ?? catId,
        departmentId: deptId,
        departmentName: dept?.name ?? "Unknown Department",
        classificationLabel,
        isProvisional: Boolean(cat?.isProvisional),
        cashInTotalPaise: cCashIn,
        expenseTotalPaise: cExp,
        cashInCount: cCashInCount,
        expenseCount: cExpCount,
        consolidatedSalesCount: cSalesCount,
      };
    })
    .filter((row) => {
      if (
        transactionType === "cash_in" &&
        row.cashInCount === 0 &&
        !row.classificationLabel.includes("Cash In")
      ) {
        return false;
      }
      if (
        transactionType === "expense" &&
        row.expenseCount === 0 &&
        !row.classificationLabel.includes("Expense")
      ) {
        return false;
      }
      if (
        (transactionType === "handover" || transactionType === "adjustment") &&
        row.cashInCount === 0 &&
        row.expenseCount === 0
      ) {
        return false;
      }
      return (
        row.cashInCount > 0 ||
        row.expenseCount > 0 ||
        !hasActiveFilters ||
        categoryId === row.categoryId
      );
    });

  const staffIds = new Set<string>(
    users
      .filter(
        (u) =>
          u.role === "staff" &&
          (departmentId === "all" || u.departmentId === departmentId) &&
          (actorUserId === "all" || u.id === actorUserId)
      )
      .map((u) => u.id)
  );
  for (const { tx } of filteredEffective) {
    if (tx.type === "cash_in" || tx.type === "expense") {
      // The owner's own entries count too, or the rows wouldn't add up to the total.
      staffIds.add(tx.actorUserId);
    }
  }

  const staffSummaries: ReportStaffSummary[] = Array.from(staffIds)
    .map((userId) => {
      const staff = usersById.get(userId);
      const postingDepartments = new Set<string>();
      let sCashIn = 0;
      let sExp = 0;
      let sCashInCount = 0;
      let sExpCount = 0;
      for (const { tx } of filteredEffective) {
        if (tx.actorUserId !== userId) continue;
        if (tx.departmentId && (tx.type === "cash_in" || tx.type === "expense")) {
          postingDepartments.add(tx.departmentId);
        }
        if (tx.type === "cash_in") {
          sCashIn += tx.amountPaise;
          sCashInCount += 1;
        } else if (tx.type === "expense") {
          sExp += tx.amountPaise;
          sExpCount += 1;
        }
      }
      const multiple = postingDepartments.size > 1;
      const postedId = multiple ? null : [...postingDepartments][0] ?? staff?.departmentId ?? null;
      return {
        userId,
        staffName: staff?.name ?? userId,
        departmentId: postedId,
        departmentName: multiple ? "Multiple departments" : postedId
          ? departmentsById.get(postedId)?.name ?? "Historical department" : staff?.role === "admin" ? "Owner" : "Unassigned",
        cashInTotalPaise: sCashIn,
        expenseTotalPaise: sExp,
        cashInCount: sCashInCount,
        expenseCount: sExpCount,
        netActivityPaise: sCashIn - sExp,
      };
    })
    .filter(
      (s) =>
        s.cashInCount > 0 ||
        s.expenseCount > 0 ||
        !hasActiveFilters ||
        actorUserId === s.userId
    );

  return { departmentSummaries, categorySummaries, staffSummaries };
}
