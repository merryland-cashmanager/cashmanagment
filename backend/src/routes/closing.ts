import "server-only";
import { closingQueryContract, lockClosingContract, recountContract, submitCountContract } from "@shared/contracts/closing";
import { defineRoute } from "@backend/core/define-route";
import { getAdminClosingWorkspace } from "@backend/services/closing/get-admin-workspace";
import { getStaffClosingWorkspace } from "@backend/services/closing/get-staff-workspace";
import { lockClosing } from "@backend/services/closing/lock-closing";
import { requestRecount } from "@backend/services/closing/request-recount";
import { submitCount } from "@backend/services/closing/submit-count";

const owner = { access: "signed_in", role: "admin" } as const;

export const staffClosingRoute = defineRoute({ access: "signed_in", role: "staff" }, (ctx) => getStaffClosingWorkspace(ctx));
export const closingWorkspaceRoute = defineRoute({ ...owner, query: closingQueryContract }, (ctx) => getAdminClosingWorkspace(ctx, ctx.query.date));
export const submitCountRoute = defineRoute({ access: "signed_in", body: submitCountContract }, (ctx) => submitCount(ctx, ctx.body, ctx.idempotencyKey));
export const recountRoute = defineRoute({ ...owner, body: recountContract }, (ctx) => requestRecount(ctx, ctx.params.id, ctx.body, ctx.idempotencyKey));
export const lockClosingRoute = defineRoute({ ...owner, body: lockClosingContract }, (ctx) => lockClosing(ctx, ctx.params.id, ctx.body, ctx.idempotencyKey));
