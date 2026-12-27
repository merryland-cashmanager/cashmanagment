import type { DepartmentCode, User } from "@/types/auth";
import type {
  AccessManagementErrorCode,
  AssignedCategorySummary,
  CashTransaction,
  Category,
  CategoryDirectoryEntry,
  CategoryPermission,
  CategoryUsageOption,
  Department,
  StaffCategoryAssignment,
  StaffDirectoryEntry,
} from "@/types/domain";

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 32;
export const USERNAME_ALLOWED_REGEX = /^[A-Za-z0-9_.-]+$/;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const CATEGORY_NAME_MAX_LENGTH = 80;
export const STAFF_NAME_MAX_LENGTH = 80;

export class AccessManagementError extends Error {
  public readonly code: AccessManagementErrorCode;

  constructor(code: AccessManagementErrorCode, message: string) {
    super(message);
    this.name = "AccessManagementError";
    this.code = code;
  }
}

export function normalizeUsernameInput(username: string): string {
  return username.trim();
}

export function getNormalizedUsernameKey(username: string): string {
  return username.trim().toLowerCase();
}

export function validateUsernameValue(
  rawUsername: string,
): { valid: true; normalized: string; key: string } | { valid: false; message: string } {
  const normalized = normalizeUsernameInput(rawUsername);
  if (!normalized) {
    return { valid: false, message: "Username is required." };
  }
  if (normalized.length < USERNAME_MIN_LENGTH) {
    return {
      valid: false,
      message: `Username must be at least ${USERNAME_MIN_LENGTH} characters.`,
    };
  }
  if (normalized.length > USERNAME_MAX_LENGTH) {
    return {
      valid: false,
      message: `Username must not exceed ${USERNAME_MAX_LENGTH} characters.`,
    };
  }
  if (!USERNAME_ALLOWED_REGEX.test(normalized)) {
    return {
      valid: false,
      message: "Username may contain only letters, numbers, underscores, hyphens, and periods.",
    };
  }
  return {
    valid: true,
    normalized,
    key: normalized.toLowerCase(),
  };
}

export function validateStaffFullName(
  rawName: string,
): { valid: true; normalized: string } | { valid: false; message: string } {
  const normalized = rawName.trim().replace(/\s+/g, " ");
  if (normalized.length < 2) {
    return { valid: false, message: "Full name must be at least 2 characters." };
  }
  if (normalized.length > STAFF_NAME_MAX_LENGTH) {
    return {
      valid: false,
      message: `Full name must not exceed ${STAFF_NAME_MAX_LENGTH} characters.`,
    };
  }
  return { valid: true, normalized };
}

export function validatePasswordValue(
  password: string,
  confirmPassword: string,
): { valid: true } | { valid: false; message: string } {
  // Never trim passwords silently: leading/trailing whitespace changes the secret.
  if (password.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    };
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return {
      valid: false,
      message: `Password must not exceed ${PASSWORD_MAX_LENGTH} characters.`,
    };
  }
  if (password !== confirmPassword) {
    return {
      valid: false,
      message: "Password confirmation does not match.",
    };
  }
  return { valid: true };
}

export function normalizeCategoryNameInput(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function getNormalizedCategoryKey(name: string): string {
  return normalizeCategoryNameInput(name).toLowerCase();
}

export function validateCategoryNameValue(
  rawName: string,
): { valid: true; normalized: string; key: string } | { valid: false; message: string } {
  const normalized = normalizeCategoryNameInput(rawName);
  if (normalized.length < 2) {
    return { valid: false, message: "Category name must be at least 2 characters." };
  }
  if (normalized.length > CATEGORY_NAME_MAX_LENGTH) {
    return {
      valid: false,
      message: `Category name must not exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`,
    };
  }
  return {
    valid: true,
    normalized,
    key: normalized.toLowerCase(),
  };
}

export function buildAvatarInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function buildStaffDisplayLabel(
  name: string,
  departmentCode: DepartmentCode | null,
): string {
  if (departmentCode === "wellness") {
    return `${name} (Wellness)`;
  }
  if (departmentCode === "pharmacy") {
    return `${name} (Pharmacy)`;
  }
  return name;
}

export function usageToAllowedTypes(
  usage: CategoryUsageOption,
): readonly ("cash_in" | "expense")[] {
  if (usage === "both") return ["cash_in", "expense"];
  if (usage === "cash_in") return ["cash_in"];
  if (usage === "expense") return ["expense"];
  throw new AccessManagementError("validation_error", "Invalid category usage.");
}

export function allowedTypesToUsage(
  allowedTypes: readonly ("cash_in" | "expense")[],
): CategoryUsageOption {
  const hasCashIn = allowedTypes.includes("cash_in");
  const hasExpense = allowedTypes.includes("expense");
  if (hasCashIn && hasExpense) return "both";
  if (hasCashIn) return "cash_in";
  return "expense";
}

export function normalizeAssignmentsForDepartment(
  assignments: readonly StaffCategoryAssignment[],
  departmentId: string,
  categoriesById: Map<string, Category>,
): StaffCategoryAssignment[] {
  const deduped = new Map<string, StaffCategoryAssignment>();
  for (const item of assignments) {
    if (!item.canCashIn && !item.canExpense) continue;
    const category = categoriesById.get(item.categoryId);
    if (!category) {
      throw new AccessManagementError(
        "validation_error",
        `Unknown category identifier: ${item.categoryId}.`,
      );
    }
    if (category.departmentId !== departmentId) {
      throw new AccessManagementError(
        "validation_error",
        `Category "${category.name}" does not belong to the selected department.`,
      );
    }
    if (!category.active) {
      throw new AccessManagementError(
        "validation_error",
        `Inactive category "${category.name}" cannot be newly assigned.`,
      );
    }
    const canCashIn =
      item.canCashIn && category.allowedTransactionTypes.includes("cash_in");
    const canExpense =
      item.canExpense && category.allowedTransactionTypes.includes("expense");
    if (!canCashIn && !canExpense) {
      throw new AccessManagementError(
        "validation_error",
        `Requested transaction permissions are not allowed for category "${category.name}".`,
      );
    }
    deduped.set(category.id, {
      categoryId: category.id,
      canCashIn,
      canExpense,
    });
  }
  return [...deduped.values()];
}

export function mergeUserCategoryPermissions(
  existingPermissions: readonly CategoryPermission[],
  userId: string,
  nextDepartmentId: string,
  validatedAssignments: readonly StaffCategoryAssignment[],
  categoriesById: Map<string, Category>,
  departmentChanged: boolean,
): CategoryPermission[] {
  const remainingOtherUsers = existingPermissions.filter((perm) => perm.userId !== userId);
  const existingForUser = existingPermissions.filter((perm) => perm.userId === userId);
  const validatedMap = new Map(validatedAssignments.map((a) => [a.categoryId, a]));

  // When department does not change, preserve dormant permissions on inactive categories
  // unless an explicit assignment replaced them, while inactive categories cannot be newly granted.
  const preservedDormant = departmentChanged
    ? []
    : existingForUser.filter((perm) => {
        if (validatedMap.has(perm.categoryId)) return false;
        const cat = categoriesById.get(perm.categoryId);
        return Boolean(cat && cat.departmentId === nextDepartmentId && !cat.active);
      });

  const updatedForUser: CategoryPermission[] = validatedAssignments.map((assignment) => ({
    userId,
    categoryId: assignment.categoryId,
    canCashIn: assignment.canCashIn,
    canExpense: assignment.canExpense,
  }));

  return [...remainingOtherUsers, ...preservedDormant, ...updatedForUser];
}


export function buildStaffDirectoryEntries(params: {
  departments: readonly Department[];
  categories: readonly Category[];
  users: readonly User[];
  permissions: readonly CategoryPermission[];
  transactions: readonly CashTransaction[];
}): StaffDirectoryEntry[] {
  const deptById = new Map(params.departments.map((d) => [d.id, d]));
  const catById = new Map(params.categories.map((c) => [c.id, c]));

  const txCountByUser = new Map<string, number>();
  for (const tx of params.transactions) {
    if (tx.type === "adjustment" || tx.entryRole === "reversal") continue;
    txCountByUser.set(tx.actorUserId, (txCountByUser.get(tx.actorUserId) ?? 0) + 1);
  }

  return params.users
    .filter((u) => u.role === "staff")
    .map((user) => {
      const dept = user.departmentId ? deptById.get(user.departmentId) : undefined;
      const userPerms = params.permissions.filter((p) => p.userId === user.id);

      const assignedCategories: AssignedCategorySummary[] = [];
      for (const perm of userPerms) {
        const cat = catById.get(perm.categoryId);
        if (!cat) continue;
        const canCashIn =
          perm.canCashIn && cat.allowedTransactionTypes.includes("cash_in");
        const canExpense =
          perm.canExpense && cat.allowedTransactionTypes.includes("expense");
        if (!canCashIn && !canExpense) continue;
        assignedCategories.push({
          ...cat,
          canCashIn,
          canExpense,
        });
      }

      const hasUsableCashInCategory = assignedCategories.some(
        (cat) => cat.active && cat.canCashIn,
      );
      const hasUsableExpenseCategory = assignedCategories.some(
        (cat) => cat.active && cat.canExpense,
      );

      return {
        id: user.id,
        username: user.username,
        name: user.name,
        displayLabel: user.displayLabel,
        role: "staff",
        departmentId: user.departmentId ?? "",
        departmentName: dept?.name ?? "Unassigned",
        active: user.active,
        status: user.active ? "active" : "inactive",
        avatarInitials: user.avatarInitials,
        ...(user.createdAt ? { createdAt: user.createdAt } : {}),
        ...(user.updatedAt ? { updatedAt: user.updatedAt } : {}),
        ...(user.createdByAdminId
          ? { createdByAdminId: user.createdByAdminId }
          : {}),
        sessionVersion: user.sessionVersion ?? 1,
        assignedCategories,
        hasUsableCashInCategory,
        hasUsableExpenseCategory,
        historicalTransactionCount: txCountByUser.get(user.id) ?? 0,
      };
    });
}

export function buildCategoryDirectoryEntries(params: {
  departments: readonly Department[];
  categories: readonly Category[];
  users: readonly User[];
  permissions: readonly CategoryPermission[];
  transactions: readonly CashTransaction[];
}): CategoryDirectoryEntry[] {
  const deptById = new Map(params.departments.map((d) => [d.id, d]));
  const catById = new Map(params.categories.map((c) => [c.id, c]));
  const staffById = new Map(
    params.users.filter((u) => u.role === "staff").map((u) => [u.id, u]),
  );

  const txCountByCategory = new Map<string, number>();
  for (const tx of params.transactions) {
    if (!tx.categoryId || tx.entryRole === "reversal") continue;
    txCountByCategory.set(
      tx.categoryId,
      (txCountByCategory.get(tx.categoryId) ?? 0) + 1,
    );
  }

  return params.categories.map((cat) => {
    const dept = deptById.get(cat.departmentId);
    const catPerms = params.permissions.filter(
      (p) =>
        p.categoryId === cat.id &&
        staffById.has(p.userId) &&
        ((p.canCashIn && cat.allowedTransactionTypes.includes("cash_in")) ||
          (p.canExpense && cat.allowedTransactionTypes.includes("expense"))),
    );

    const activeStaffPerms = catPerms.filter((p) => staffById.get(p.userId)?.active);
    const staffAtRiskIfDisabledNames: string[] = [];

    for (const perm of activeStaffPerms) {
      const staff = staffById.get(perm.userId);
      if (!staff) continue;
      const otherActivePerms = params.permissions.filter(
        (other) => other.userId === staff.id && other.categoryId !== cat.id,
      );
      const hasOtherCashIn = otherActivePerms.some((other) => {
        const c = catById.get(other.categoryId);
        return Boolean(
          c &&
            c.active &&
            other.canCashIn &&
            c.allowedTransactionTypes.includes("cash_in"),
        );
      });
      const hasOtherExpense = otherActivePerms.some((other) => {
        const c = catById.get(other.categoryId);
        return Boolean(
          c &&
            c.active &&
            other.canExpense &&
            c.allowedTransactionTypes.includes("expense"),
        );
      });

      const losesAllCashIn =
        perm.canCashIn &&
        cat.allowedTransactionTypes.includes("cash_in") &&
        !hasOtherCashIn;
      const losesAllExpense =
        perm.canExpense &&
        cat.allowedTransactionTypes.includes("expense") &&
        !hasOtherExpense;

      if (losesAllCashIn || losesAllExpense) {
        staffAtRiskIfDisabledNames.push(staff.name);
      }
    }

    return {
      id: cat.id,
      departmentId: cat.departmentId,
      departmentName: dept?.name ?? cat.departmentId,
      name: cat.name,
      allowedTransactionTypes: [...cat.allowedTransactionTypes],
      usage: allowedTypesToUsage(cat.allowedTransactionTypes),
      supportsConsolidatedCollection: cat.supportsConsolidatedCollection,
      active: cat.active,
      status: cat.active ? "active" : "inactive",
      isProvisional: Boolean(cat.isProvisional),
      assignedStaffCount: catPerms.length,
      activeAssignedStaffCount: activeStaffPerms.length,
      staffAtRiskIfDisabledNames,
      historicalTransactionCount: txCountByCategory.get(cat.id) ?? 0,
      ...(cat.createdAt ? { createdAt: cat.createdAt } : {}),
      ...(cat.updatedAt ? { updatedAt: cat.updatedAt } : {}),
    };
  });
}
