import "server-only";
import { commitCorrectionContract, createRequestContract, previewCorrectionContract, rejectRequestContract } from "@shared/contracts/correction";
import { defineRoute } from "@backend/core/define-route";
import { commitCorrection } from "@backend/services/corrections/commit-correction";
import { createCorrectionRequest } from "@backend/services/corrections/create-request";
import { listCorrectionRequests } from "@backend/services/corrections/list-requests";
import { previewCorrection } from "@backend/services/corrections/preview-correction";
import { rejectCorrectionRequest } from "@backend/services/corrections/reject-request";

const owner = { access: "signed_in", role: "admin" } as const;

export const createRequestRoute = defineRoute({ access: "signed_in", role: "staff", body: createRequestContract }, (ctx) =>
  createCorrectionRequest(ctx, ctx.body, ctx.idempotencyKey),
);
export const listRequestsRoute = defineRoute(owner, (ctx) => listCorrectionRequests(ctx));
export const rejectRequestRoute = defineRoute({ ...owner, body: rejectRequestContract }, (ctx) =>
  rejectCorrectionRequest(ctx, ctx.params.id, ctx.body, ctx.idempotencyKey),
);
export const previewCorrectionRoute = defineRoute({ ...owner, body: previewCorrectionContract }, (ctx) => previewCorrection(ctx, ctx.body));
export const commitCorrectionRoute = defineRoute({ ...owner, body: commitCorrectionContract }, (ctx) => commitCorrection(ctx, ctx.body, ctx.idempotencyKey));
