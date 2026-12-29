import "server-only";
import { activationContract, createStaffContract, resetPasswordContract, updateStaffContract } from "@shared/contracts/staff";
import { defineRoute } from "@backend/core/define-route";
import { createStaff } from "@backend/services/staff/create-staff";
import { getStaffWorkspace } from "@backend/services/staff/get-workspace";
import { resetPassword } from "@backend/services/staff/reset-password";
import { setStaffActivation } from "@backend/services/staff/set-activation";
import { updateStaff } from "@backend/services/staff/update-staff";

const owner = { access: "signed_in", role: "admin" } as const;

export const staffWorkspaceRoute = defineRoute(owner, (ctx) => getStaffWorkspace(ctx));

export const createStaffRoute = defineRoute({ ...owner, body: createStaffContract }, async (ctx) => {
  await createStaff(ctx, ctx.body);
  return { workspace: await getStaffWorkspace(ctx) };
});

export const updateStaffRoute = defineRoute({ ...owner, body: updateStaffContract }, async (ctx) => {
  await updateStaff(ctx, ctx.params.id, ctx.body);
  return { workspace: await getStaffWorkspace(ctx) };
});

export const resetPasswordRoute = defineRoute({ ...owner, body: resetPasswordContract }, async (ctx) => {
  await resetPassword(ctx, ctx.params.id, ctx.body);
  return { workspace: await getStaffWorkspace(ctx) };
});

export const setStaffActivationRoute = defineRoute({ ...owner, body: activationContract }, async (ctx) => {
  await setStaffActivation(ctx, ctx.params.id, ctx.body);
  return { workspace: await getStaffWorkspace(ctx) };
});
