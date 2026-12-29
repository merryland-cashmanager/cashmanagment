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
