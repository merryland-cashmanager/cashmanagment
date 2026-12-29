import { AccessManagementError } from "@/lib/access-management";
import { callApi, unwrap } from "@/services/http-client";
import type { CategoryActivationInput, CategoryCreateInput, CategoryManagementWorkspaceData, CategoryUpdateInput } from "@shared/types/catalog";
import type { AccessManagementErrorCode, ServiceError } from "@shared/types/service-result";

const toError = (error: ServiceError) => new AccessManagementError(error.code as AccessManagementErrorCode, error.message);
type Saved = { workspace: CategoryManagementWorkspaceData };
const save = async (method: "POST" | "PATCH", path: string, body: unknown) => unwrap(await callApi<Saved>(method, path, { body }), toError);

export const categoryManagementService = {
  getWorkspaceData: async () => unwrap(await callApi<CategoryManagementWorkspaceData>("GET", "/api/categories"), toError),
  createCategory: (input: CategoryCreateInput) => save("POST", "/api/categories", input),
  updateCategory: (input: CategoryUpdateInput) => save("PATCH", `/api/categories/${input.categoryId}`, input),
  setCategoryActivation: (input: CategoryActivationInput) => save("PATCH", `/api/categories/${input.categoryId}/activation`, input),
};
