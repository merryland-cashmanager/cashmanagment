import { callApi } from "@/services/http-client";
import type { User } from "@shared/types/auth";
import type { CatalogContext, Category, CategoryPermission, Department } from "@shared/types/catalog";
import type { ServiceResult } from "@shared/types/service-result";

export interface UserCatalogContext {
  department: Department | null;
  categories: readonly Category[];
  permissions: readonly CategoryPermission[];
}

const getContext = () => callApi<CatalogContext>("GET", "/api/catalog");

export const catalogService = {
  getCatalogSnapshot: getContext,

  async getDepartmentForUser(user: User): Promise<ServiceResult<Department | null>> {
    const result = await getContext();
    if (!result.ok) return result;
    return { ok: true, data: result.data.department ?? result.data.departments.find((item) => item.id === user.departmentId) ?? null };
  },

  /** The server sends staff only their own categories. */
  async getUserCatalogContext(user: User): Promise<ServiceResult<UserCatalogContext>> {
    const result = await getContext();
    if (!result.ok) return result;
    const { department, categories, permissions } = result.data;
    return { ok: true, data: { department, categories, permissions: permissions.filter((item) => user.role === "admin" || item.userId === user.id) } };
  },
};
