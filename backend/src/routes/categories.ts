import "server-only";
import { createCategoryContract, updateCategoryContract } from "@shared/contracts/category";
import { activationContract } from "@shared/contracts/staff";
import { defineRoute } from "@backend/core/define-route";
import { createCategory } from "@backend/services/categories/create-category";
import { getCatalog } from "@backend/services/categories/get-catalog";
import { getCategoryWorkspace } from "@backend/services/categories/get-workspace";
import { setCategoryActivation } from "@backend/services/categories/set-activation";
import { updateCategory } from "@backend/services/categories/update-category";

const owner = { access: "signed_in", role: "admin" } as const;

/** Departments, categories and access the signed-in person may see. */
export const catalogRoute = defineRoute({ access: "signed_in" }, (ctx) => getCatalog(ctx));

export const categoryWorkspaceRoute = defineRoute(owner, (ctx) => getCategoryWorkspace(ctx));

export const createCategoryRoute = defineRoute({ ...owner, body: createCategoryContract }, async (ctx) => {
  await createCategory(ctx, ctx.body);
  return { workspace: await getCategoryWorkspace(ctx) };
});

export const updateCategoryRoute = defineRoute({ ...owner, body: updateCategoryContract }, async (ctx) => {
  await updateCategory(ctx, ctx.params.id, ctx.body);
  return { workspace: await getCategoryWorkspace(ctx) };
});

export const setCategoryActivationRoute = defineRoute({ ...owner, body: activationContract }, async (ctx) => {
  await setCategoryActivation(ctx, ctx.params.id, ctx.body);
  return { workspace: await getCategoryWorkspace(ctx) };
});
