import "server-only";
import type { CreateRequestInput } from "@shared/contracts/correction";
import type { CorrectionRequest } from "@shared/types/correction";
import { formatINR } from "@shared/utils/money";
import { appError } from "@backend/core/errors";
import { requireCorrectable, validateCorrectedFields } from "@backend/domain/correction-rules";
import { writeAudit } from "@backend/queries/audit";
import { findPendingRequest, insertRequest } from "@backend/queries/correction";
import { findClosingByDate } from "@backend/queries/closing-record";
import { insertNotification } from "@backend/queries/notification";
import { nextReferenceCode } from "@backend/queries/transaction";
import { requireVisibleEntry } from "@backend/services/ledger/get-transaction";
import { requireCategoryAccess } from "@backend/services/ledger/require-category-access";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import type { ActionContext } from "@backend/types/context";
import { loadRequest } from "./load-request";
import { readCorrectionCatalog } from "./read-catalog";

/** Staff ask the owner to fix one of today's entries. No money moves. */
export function createCorrectionRequest(
  ctx: ActionContext,
  input: CreateRequestInput,
  idempotencyKey: string | null,
): Promise<{ request: CorrectionRequest; notificationCreated: boolean; wasIdempotentReplay: boolean }> {
  const { openedBusinessDate, ...payload } = input;
  return runLedgerWrite(ctx, {
    action: "correction_request",
    idempotencyKey,
    payload,
    openedBusinessDate,
    write: async (write) => {
      const { tx, actor, today, now } = write;
      const original = await requireVisibleEntry(tx, actor, input.transactionId, today);
      requireCorrectable(original);
      const closing = await findClosingByDate(tx, original.businessDate);
      if (closing?.status !== "open") throw appError("closed_day", "Today's cash is counted or locked. Correction requests are paused.");
      if (await findPendingRequest(tx, original.id)) {
        throw appError("duplicate_submission", "A request for this entry is already waiting for the owner.");
      }
      const catalog = await readCorrectionCatalog(tx);
      const changes = validateCorrectedFields(original, input, catalog);
      const type = original.type as "cash_in" | "expense";
      if (changes.categoryId && changes.categoryId !== original.categoryId) {
        await requireCategoryAccess(tx, actor, original.departmentId ?? undefined, changes.categoryId, type);
      }

      const referenceCode = await nextReferenceCode(tx, "CT-CR");
      const id = await insertRequest(tx, { referenceCode, transactionId: original.id, requestedById: actor.id, kind: input.kind, changes, reason: input.reason, now });
      const amount = formatINR(original.amountPaise);
      const proposed = input.kind === "reversal_only" ? 0 : (changes.amountPaise ?? original.amountPaise);
      await insertNotification(tx, {
        eventKey: `correction_requested:${id}`,
        type: "correction_requested",
        correctionRequestId: id,
        transactionId: original.id,
        createdAt: now,
        details: {
          title: `Correction Requested · ${original.referenceCode}`,
          message:
            input.kind === "reversal_only"
              ? `${actor.name} requested a reversal of ${original.referenceCode} (${amount}).`
              : `${actor.name} requested a correction on ${original.referenceCode}: ${amount} → ${formatINR(proposed)}.`,
          actorName: actor.name,
          actorUserId: actor.id,
          departmentId: original.departmentId ?? undefined,
          amountPaise: input.kind === "reversal_only" ? original.amountPaise : proposed,
          purpose: input.reason,
          transactionRef: original.referenceCode,
          businessDate: original.businessDate,
        },
      });
      await writeAudit(write, [
        {
          action: "correction_requested",
          entityType: "correction_request",
          entityId: id,
          entityLabel: referenceCode,
          before: { amountPaise: original.amountPaise, categoryName: original.categoryName },
          after: { kind: input.kind, amountPaise: proposed, relatedReferences: [original.referenceCode] },
          reason: input.reason,
        },
      ]);
      return { resultId: id };
    },
    load: async (tx, id) => ({ ...(await loadRequest(tx, id)), notificationCreated: true }),
  });
}
