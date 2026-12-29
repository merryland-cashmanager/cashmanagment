import type { DepartmentCode, UserRole } from "@shared/types/auth";

export interface Department {
  id: string;
  code: DepartmentCode;
  name: string;
  description: string;
  active: boolean;
}

export interface Category {
  id: string;
  departmentId: string;
  name: string;
  allowedTransactionTypes: readonly ("cash_in" | "expense")[];
  supportsConsolidatedCollection: boolean;
  active: boolean;
  /** True for provisional categories pending owner confirmation before production. */
  isProvisional?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryPermission {
  userId: string;
  categoryId: string;
  canCashIn: boolean;
  canExpense: boolean;
}

export interface AssignedCategorySummary extends Category {
  canCashIn: boolean;
  canExpense: boolean;
}

export type AccountStatus = "active" | "inactive";

export type CatalogRevision = number;

export type CategoryUsageOption = "cash_in" | "expense" | "both";

export type CategoryUsageFilter = "all" | CategoryUsageOption;

export interface StaffCategoryAssignment {
  categoryId: string;
  canCashIn: boolean;
  canExpense: boolean;
}

export interface StaffAccountInput {
  name: string;
  username: string;
  initialPassword: string;
  confirmPassword: string;
  departmentId: string;
  categoryAssignments: readonly StaffCategoryAssignment[];
  active?: boolean;
}

export interface StaffAccountUpdate {
  userId: string;
  name: string;
  username: string;
  departmentId: string;
  categoryAssignments: readonly StaffCategoryAssignment[];
  confirmDepartmentChange?: boolean;
  expectedUpdatedAt?: string | null;
  expectedCatalogRevision?: CatalogRevision;
}

export interface StaffPasswordResetInput {
  userId: string;
  newPassword: string;
  confirmPassword: string;
  confirmed: boolean;
  expectedCatalogRevision?: CatalogRevision;
}

export interface StaffActivationInput {
  userId: string;
  active: boolean;
  confirmed: boolean;
  expectedCatalogRevision?: CatalogRevision;
}

export interface CategoryCreateInput {
  name: string;
  departmentId: string;
  usage: CategoryUsageOption;
  supportsConsolidatedCollection?: boolean;
  active?: boolean;
  isProvisional?: boolean;
}

export interface CategoryUpdateInput {
  categoryId: string;
  name: string;
  departmentId?: string;
  usage: CategoryUsageOption;
  confirmedAccessImpact?: boolean;
  expectedCatalogRevision?: CatalogRevision;
}

export interface CategoryActivationInput {
  categoryId: string;
  active: boolean;
  confirmed: boolean;
  expectedCatalogRevision?: CatalogRevision;
}

export interface StaffDirectoryEntry {
  id: string;
  username: string;
  name: string;
  displayLabel: string;
  role: "staff";
  departmentId: string;
  departmentName: string;
  active: boolean;
  status: AccountStatus;
  avatarInitials: string;
  createdAt?: string;
  updatedAt?: string;
  createdByAdminId?: string;
  sessionVersion: number;
  assignedCategories: readonly AssignedCategorySummary[];
  /** True if account has at least one active assigned category supporting Cash In or Expense. */
  hasUsableCashInCategory: boolean;
  hasUsableExpenseCategory: boolean;
  historicalTransactionCount: number;
}

export interface CategoryDirectoryEntry {
  id: string;
  departmentId: string;
  departmentName: string;
  name: string;
  allowedTransactionTypes: readonly ("cash_in" | "expense")[];
  usage: CategoryUsageOption;
  supportsConsolidatedCollection: boolean;
  active: boolean;
  status: AccountStatus;
  isProvisional: boolean;
  assignedStaffCount: number;
  activeAssignedStaffCount: number;
  /** Staff who currently use this category and would lose coverage for Cash In or Expense if deactivated/restricted. */
  staffAtRiskIfDisabledNames: readonly string[];
  historicalTransactionCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffManagementWorkspaceData {
  catalogRevision: CatalogRevision;
  departments: readonly Department[];
  categories: readonly Category[];
  staffEntries: readonly StaffDirectoryEntry[];
  totalStaffCount: number;
  activeStaffCount: number;
  inactiveStaffCount: number;
}

export interface CategoryManagementWorkspaceData {
  catalogRevision: CatalogRevision;
  departments: readonly Department[];
  categories: readonly CategoryDirectoryEntry[];
  totalCategoryCount: number;
  activeCategoryCount: number;
  inactiveCategoryCount: number;
  staffEntries: readonly StaffDirectoryEntry[];
}

/** What a signed-in person may pick from. Staff get only their own department, categories and permissions. */
export interface CatalogContext {
  department: Department | null;
  departments: readonly Department[];
  categories: readonly Category[];
  permissions: readonly CategoryPermission[];
  /** Everyone, for the owner only. */
  users: readonly { id: string; name: string; displayLabel: string; role: UserRole; active: boolean; departmentId: string | null }[];
}
