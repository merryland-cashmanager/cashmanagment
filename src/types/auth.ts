export type UserRole = "admin" | "staff";

export type DepartmentCode = "wellness" | "pharmacy";

export interface User {
  id: string;
  username: string;
  name: string;
  displayLabel: string;
  role: UserRole;
  departmentId: string | null;
  active: boolean;
  avatarInitials: string;
  /** Optional timestamps recorded for dynamically created/updated accounts; never fabricated for initial seed users. */
  createdAt?: string;
  updatedAt?: string;
  createdByAdminId?: string;
  /** Incremented whenever password, username, department, or active status changes to invalidate stale sessions. */
  sessionVersion?: number;
}

export interface SignInCredentials {
  username: string;
  password: string;
}

export interface Session {
  user: User;
  signedInAt: string;
  isDemoSession: true;
  sessionVersion?: number;
}

export type AuthErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "invalid_credentials"
  | "inactive_account";
