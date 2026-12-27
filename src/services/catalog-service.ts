import { getAssignedCategoriesForUser } from "@/lib/permissions";
import { authRepository, catalogRepository } from "@/repositories";
import type {
  Category,
  CategoryPermission,
  Department,
  ServiceResult,
  User,
} from "@/types";

export interface CatalogSnapshot {
  departments: readonly Department[];
  categories: readonly Category[];
  users: readonly User[];
}

export interface UserCatalogContext {
  department: Department | null;
  categories: Category[];
  permissions: readonly CategoryPermission[];
}

export const catalogService = {
  async getCatalogSnapshot(): Promise<ServiceResult<CatalogSnapshot>> {
    try {
      const session = await authRepository.getSession();
      if (!session || session.user.role !== "admin") {
        return { ok: false, error: { code: "forbidden", message: "Catalog access denied." } };
      }
      const [departments, categories, users] = await Promise.all([
        catalogRepository.listDepartments(),
        catalogRepository.listCategories(),
        catalogRepository.listUsers(),
      ]);
      return {
        ok: true,
        data: { departments, categories, users },
      };
    } catch {
      return {
        ok: false,
        error: {
          code: "unavailable",
          message: "Unable to load catalog snapshot.",
        },
      };
    }
  },

  async listDepartments(): Promise<ServiceResult<readonly Department[]>> {
    try {
      const session = await authRepository.getSession();
      if (!session) {
        return { ok: false, error: { code: "forbidden", message: "Catalog access denied." } };
      }
      const departments = await catalogRepository.listDepartments();
      return { ok: true, data: departments };
    } catch {
      return {
        ok: false,
        error: {
          code: "unavailable",
          message: "Unable to load departments.",
        },
      };
    }
  },

  async getDepartmentForUser(
    user: User
  ): Promise<ServiceResult<Department | null>> {
    try {
      const session = await authRepository.getSession();
      if (!session || session.user.id !== user.id) {
        return { ok: false, error: { code: "forbidden", message: "Catalog access denied." } };
      }
      user = session.user;
      if (!user.departmentId) {
        return { ok: true, data: null };
      }
      const department = await catalogRepository.getDepartmentById(
        user.departmentId
      );
      return { ok: true, data: department };
    } catch {
      return {
        ok: false,
        error: {
          code: "unavailable",
          message: "Unable to resolve department assignment.",
        },
      };
    }
  },

  async getUserCatalogContext(
    user: User
  ): Promise<ServiceResult<UserCatalogContext>> {
    try {
      const session = await authRepository.getSession();
      if (!session || session.user.id !== user.id) {
        return { ok: false, error: { code: "forbidden", message: "Catalog access denied." } };
      }
      user = session.user;
      const [department, allCategories, permissions] = await Promise.all([
        user.departmentId
          ? catalogRepository.getDepartmentById(user.departmentId)
          : Promise.resolve(null),
        catalogRepository.listCategories(),
        catalogRepository.listCategoryPermissions(),
      ]);

      const categories = getAssignedCategoriesForUser(
        user,
        allCategories,
        permissions
      );

      return {
        ok: true,
        data: {
          department,
          categories,
          permissions:
            user.role === "admin"
              ? permissions
              : permissions.filter((perm) => perm.userId === user.id),
        },
      };
    } catch {
      return {
        ok: false,
        error: {
          code: "unavailable",
          message: "Unable to load assigned categories.",
        },
      };
    }
  },
};
