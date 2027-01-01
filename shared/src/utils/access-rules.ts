import type { DepartmentCode } from "@shared/types/auth";
import type { Category, CategoryUsageOption, StaffCategoryAssignment } from "@shared/types/catalog";
import type { AccessManagementErrorCode } from "@shared/types/service-result";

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

export function getNormalizedUsernameKey(username: string): string {
  return username.trim().toLowerCase();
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
