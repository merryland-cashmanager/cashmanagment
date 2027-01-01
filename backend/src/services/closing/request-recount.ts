import "server-only";
import type { RecountRequest } from "@shared/contracts/closing";
import type { DailyClosing } from "@shared/types/closing";
import { appError, notFound } from "@backend/core/errors";
import { writeAudit } from "@backend/queries/audit";
import { saveRecountRequest } from "@backend/queries/closing";
import { findClosing } from "@backend/queries/closing-record";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import type { ActionContext } from "@backend/types/context";
import { loadClosing } from "./load-closing";

/** Opens the day again and asks for a new count. The first count stays on record. */
export function requestRecount(
  ctx: ActionContext,
  closingId: string,
  input: RecountRequest,
  idempotencyKey: string | null,
): Promise<{ closing: DailyClosing; wasIdempotentReplay: boolean }> {
  return runLedgerWrite(ctx, {
    action: "request_recount",
    idempotencyKey,
    payload: { closingId, ...input },
    write: async (write) => {
      const closing = await findClosing(write.tx, closingId);
      if (!closing) throw notFound("Closing");
      const latest = closing.submissions.at(-1);
      if (closing.status !== "submitted" || !latest || latest.recount || latest.revisionNumber !== input.expectedRevisionNumber) {
        throw appError("conflict", "This closing changed since you opened it. Reload the page and check it again.");
      }
      await saveRecountRequest(write.tx, closingId, latest.revisionNumber, { byId: write.actor.id, at: write.now, reason: input.reason });
      await writeAudit(write, [
        {
          action: "closing_recount_requested", entityType: "closing", entityId: closingId, entityLabel: closing.businessDate, businessDate: closing.businessDate,
          after: { revisionNumber: latest.revisionNumber, countedPaise: latest.countedPaise }, reason: input.reason,
        },
      ]);
      return { resultId: closingId };
    },
    load: async (tx, id) => ({ closing: (await loadClosing(tx, id, ctx.actor)).closing }),
  });
}
