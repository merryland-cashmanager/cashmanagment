import "server-only";
import { createHandoverContract } from "@shared/contracts/handover";
import { defineRoute } from "@backend/core/define-route";
import { createHandover } from "@backend/services/handover/create-handover";
import { getHandoverWorkspace } from "@backend/services/handover/get-workspace";

const owner = { access: "signed_in", role: "admin" } as const;

export const handoverWorkspaceRoute = defineRoute(owner, (ctx) => getHandoverWorkspace(ctx));
export const createHandoverRoute = defineRoute({ ...owner, body: createHandoverContract }, (ctx) => createHandover(ctx, ctx.body, ctx.idempotencyKey));
