import {
  AccessManagementError,
  buildCategoryDirectoryEntries,
  buildStaffDirectoryEntries,
} from "@/lib/access-management";
import {
  authRepository,
  categoryManagementRepository,
  type AuthRepository,
  type CatalogManagementSnapshot,
  type CategoryManagementRepository,
} from "@/repositories";
import type {
  CategoryActivationInput,
  CategoryCreateInput,
  CategoryManagementWorkspaceData,
  CategoryUpdateInput,
  User,
} from "@/types";

export interface CategoryManagementServiceDeps {
  authRepo: AuthRepository;
  categoryRepo: CategoryManagementRepository;
}

const defaultDeps: CategoryManagementServiceDeps = {
  authRepo: authRepository,
  categoryRepo: categoryManagementRepository,
};

async function requireAdminSession(
  deps: CategoryManagementServiceDeps,
): Promise<User> {
  const session = await deps.authRepo.getSession();
  if (!session) {
    throw new AccessManagementError(
      "session_invalidated",
      "Your session expired or is missing. Sign in as Admin to continue.",
    );
  }
  if (session.user.role !== "admin" || !session.user.active) {
    await deps.authRepo.denied?.("admin").catch(() => undefined);
    throw new AccessManagementError(
      "unauthorized",
      "Only the Owner / Admin may access Category management.",
    );
  }
  return session.user;
}

function toWorkspaceData(
  snapshot: CatalogManagementSnapshot,
): CategoryManagementWorkspaceData {
  const categories = buildCategoryDirectoryEntries(snapshot);
  const staffEntries = buildStaffDirectoryEntries(snapshot);
  const activeCategoryCount = categories.filter((c) => c.active).length;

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

export function createCategoryManagementService(
  deps: CategoryManagementServiceDeps = defaultDeps,
) {
  return {
    async getWorkspaceData(): Promise<CategoryManagementWorkspaceData> {
      await requireAdminSession(deps);
      const snapshot = await deps.categoryRepo.getWorkspaceSnapshot();
      return toWorkspaceData(snapshot);
    },

    async createCategory(input: CategoryCreateInput) {
      const actorAdmin = await requireAdminSession(deps);
      const result = await deps.categoryRepo.createCategory({
        actorAdmin,
        input,
      });
      const snapshot = await deps.categoryRepo.getWorkspaceSnapshot();
      return {
        ...result,
        workspace: toWorkspaceData(snapshot),
      };
    },

    async updateCategory(input: CategoryUpdateInput) {
      const actorAdmin = await requireAdminSession(deps);
      const result = await deps.categoryRepo.updateCategory({
        actorAdmin,
        input,
      });
      const snapshot = await deps.categoryRepo.getWorkspaceSnapshot();
      return {
        ...result,
        workspace: toWorkspaceData(snapshot),
      };
    },

    async setCategoryActivation(input: CategoryActivationInput) {
      const actorAdmin = await requireAdminSession(deps);
      const result = await deps.categoryRepo.setCategoryActivation({
        actorAdmin,
        input,
      });
      const snapshot = await deps.categoryRepo.getWorkspaceSnapshot();
      return {
        ...result,
        workspace: toWorkspaceData(snapshot),
      };
    },
  };
}

export const categoryManagementService = createCategoryManagementService();
