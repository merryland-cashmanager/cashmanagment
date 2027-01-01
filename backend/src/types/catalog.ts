import type { UserRole } from "@shared/types/auth";
import type { Category, CategoryPermission, Department } from "@shared/types/catalog";

export interface UserRecord {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  departmentId: string | null;
  active: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  createdById: string | null;
}

/** Everything the staff and category screens are built from. */
export interface CatalogSnapshot {
  catalogRevision: number;
  departments: readonly Department[];
  categories: readonly Category[];
  users: readonly UserRecord[];
  permissions: readonly CategoryPermission[];
  entriesByUser: ReadonlyMap<string, number>;
  entriesByCategory: ReadonlyMap<string, number>;
}
