import "server-only";
import { createCashInContract } from "@shared/contracts/cash-in";
import { defineRoute } from "@backend/core/define-route";
import { createCashIn } from "@backend/services/cash-in/create-cash-in";

export const createCashInRoute = defineRoute({ access: "signed_in", body: createCashInContract }, (ctx) => createCashIn(ctx, ctx.body, ctx.idempotencyKey));
