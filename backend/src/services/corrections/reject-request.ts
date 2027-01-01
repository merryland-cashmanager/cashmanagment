import "server-only";
import type { RejectRequestInput } from "@shared/contracts/correction";
import type { CorrectionRequest } from "@shared/types/correction";
import { appError, notFound } from "@backend/core/errors";
import { writeAudit } from "@backend/queries/audit";
import { findRequest, resolveRequest } from "@backend/queries/correction";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import type { ActionContext } from "@backend/types/context";
import { loadRequest } from "./load-request";

export function rejectCorrectionRequest(
  ctx: ActionContext,
  requestId: string,
  input: RejectRequestInput,
  idempotencyKey: string | null,
): Promise<{ request: CorrectionRequest; wasIdempotentReplay: boolean }> {
  return runLedgerWrite(ctx, {
    action: "correction_reject",
    idempotencyKey,
    payload: { requestId, reason: input.reason },
    write: async (write) => {
      const request = await findRequest(write.tx, requestId);
      if (!request) throw notFound("Correction request");
      if (request.status !== "pending") throw appError("conflict", `This request was already ${request.status}.`);
      await resolveRequest(write.tx, requestId, { status: "rejected", byId: write.actor.id, at: write.now, reason: input.reason });
      await writeAudit(write, [
        { action: "correction_request_rejected", entityType: "correction_request", entityId: requestId, entityLabel: request.referenceCode, reason: input.reason },
      ]);
      return { resultId: requestId };
    },
    load: loadRequest,
  });
}
