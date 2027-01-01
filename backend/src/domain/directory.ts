import type {
  AssignedCategorySummary,
  Category,
  CategoryDirectoryEntry,
  CategoryManagementWorkspaceData,
  CategoryPermission,
  StaffDirectoryEntry,
  StaffManagementWorkspaceData,
} from "@shared/types/catalog";
import { allowedTypesToUsage, buildAvatarInitials, buildStaffDisplayLabel } from "@shared/utils/access-rules";
import type { CatalogSnapshot } from "../types/catalog";

/** A permission counts only for what its category still offers. */
function usableAccess(permission: CategoryPermission, category: Category) {
  return {
    canCashIn: permission.canCashIn && category.allowedTransactionTypes.includes("cash_in"),
    canExpense: permission.canExpense && category.allowedTransactionTypes.includes("expense"),
  };
}

export function assignedCategoriesOf(userId: string, categories: readonly Category[], permissions: readonly CategoryPermission[]): AssignedCategorySummary[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return permissions.flatMap((permission) => {
    const category = permission.userId === userId ? byId.get(permission.categoryId) : undefined;
    if (!category) return [];
    const access = usableAccess(permission, category);
    return access.canCashIn || access.canExpense ? [{ ...category, ...access }] : [];
  });
}

function buildStaffEntries(snapshot: CatalogSnapshot): StaffDirectoryEntry[] {
  const departments = new Map(snapshot.departments.map((department) => [department.id, department]));
  return snapshot.users
    .filter((user) => user.role === "staff")
    .map((user) => {
      const department = departments.get(user.departmentId ?? "");
      const assignedCategories = assignedCategoriesOf(user.id, snapshot.categories, snapshot.permissions);
      return {
        id: user.id,
        username: user.username,
        name: user.name,
        displayLabel: buildStaffDisplayLabel(user.name, department?.code ?? null),
        role: "staff",
        departmentId: user.departmentId ?? "",
        departmentName: department?.name ?? "Unassigned",
        active: user.active,
        status: user.active ? "active" : "inactive",
        avatarInitials: buildAvatarInitials(user.name),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        ...(user.createdById ? { createdByAdminId: user.createdById } : {}),
        sessionVersion: user.version,
        assignedCategories,
        hasUsableCashInCategory: assignedCategories.some((category) => category.active && category.canCashIn),
        hasUsableExpenseCategory: assignedCategories.some((category) => category.active && category.canExpense),
        historicalTransactionCount: snapshot.entriesByUser.get(user.id) ?? 0,
      };
    });
}

function buildCategoryEntries(snapshot: CatalogSnapshot, staff: readonly StaffDirectoryEntry[]): CategoryDirectoryEntry[] {
  const departmentNames = new Map(snapshot.departments.map((department) => [department.id, department.name]));
  return snapshot.categories.map((category) => {
    const assigned = staff.filter((person) => person.assignedCategories.some((item) => item.id === category.id));
    const active = assigned.filter((person) => person.active);
    const atRisk = active.filter((person) => {
      const own = person.assignedCategories.find((item) => item.id === category.id);
      const others = person.assignedCategories.filter((item) => item.id !== category.id && item.active);
      return Boolean(
        (own?.canCashIn && !others.some((item) => item.canCashIn)) || (own?.canExpense && !others.some((item) => item.canExpense)),
      );
    });
    return {
      id: category.id,
      departmentId: category.departmentId,
      departmentName: departmentNames.get(category.departmentId) ?? "",
      name: category.name,
      allowedTransactionTypes: category.allowedTransactionTypes,
      usage: allowedTypesToUsage(category.allowedTransactionTypes),
      supportsConsolidatedCollection: category.supportsConsolidatedCollection,
      active: category.active,
      status: category.active ? "active" : "inactive",
      isProvisional: Boolean(category.isProvisional),
      assignedStaffCount: assigned.length,
      activeAssignedStaffCount: active.length,
      staffAtRiskIfDisabledNames: atRisk.map((person) => person.name),
      historicalTransactionCount: snapshot.entriesByCategory.get(category.id) ?? 0,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  });
}

export function buildStaffWorkspace(snapshot: CatalogSnapshot): StaffManagementWorkspaceData {
  const staffEntries = buildStaffEntries(snapshot);
  const activeStaffCount = staffEntries.filter((entry) => entry.active).length;
  return {
    catalogRevision: snapshot.catalogRevision,
    departments: snapshot.departments,
    categories: snapshot.categories,
    staffEntries,
    totalStaffCount: staffEntries.length,
    activeStaffCount,
    inactiveStaffCount: staffEntries.length - activeStaffCount,
  };
}

export function buildCategoryWorkspace(snapshot: CatalogSnapshot): CategoryManagementWorkspaceData {
  const staffEntries = buildStaffEntries(snapshot);
  const categories = buildCategoryEntries(snapshot, staffEntries);
  const activeCategoryCount = categories.filter((category) => category.active).length;
  return {
    catalogRevision: snapshot.catalogRevision,
    departments: snapshot.departments,
    categories,
    totalCategoryCount: categories.length,
    activeCategoryCount,
    inactiveCategoryCount: categories.length - activeCategoryCount,
    staffEntries,
  };
}

/** "Yoga (Cash In+Expense), Food (Cash In)": how access is written in the history. */
export function describeAccess(categories: readonly AssignedCategorySummary[]): string {
  return (
    categories
      .map((category) => `${category.name} (${[category.canCashIn && "Cash In", category.canExpense && "Expense"].filter(Boolean).join("+")})`)
      .sort()
      .join(", ") || "None"
  );
}
