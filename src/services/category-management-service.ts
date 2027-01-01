import { callApi } from "@/services/http-client";
import type { CategoryActivationInput, CategoryCreateInput, CategoryManagementWorkspaceData, CategoryUpdateInput } from "@shared/types/catalog";

export const categoryManagementService = {
  getWorkspaceData: () => callApi<CategoryManagementWorkspaceData>("GET", "/api/categories"),
  createCategory: (body: CategoryCreateInput) => callApi("POST", "/api/categories", { body }),
  updateCategory: (body: CategoryUpdateInput) => callApi("PATCH", `/api/categories/${body.categoryId}`, { body }),
  setCategoryActivation: (body: CategoryActivationInput) => callApi("PATCH", `/api/categories/${body.categoryId}/activation`, { body }),
};
