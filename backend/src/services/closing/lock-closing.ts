import "server-only";
import type { LockClosingRequest } from "@shared/contracts/closing";
import type { ClosingFinalizationResult } from "@shared/types/closing";
import { formatBusinessDate } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import { appError, invalidInput, notFound } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { requireEnoughCash } from "@backend/domain/balance";
import { getLifecycle } from "@backend/domain/closing-stage";
import { writeAudit } from "@backend/queries/audit";
import { listOpenDays, lockDay } from "@backend/queries/closing";
import { findClosing } from "@backend/queries/closing-record";
import { countPendingRequests } from "@backend/queries/correction";
import { insertTransaction, nextReferenceCode } from "@backend/queries/transaction";
import { auditMovedOpenings } from "@backend/services/ledger/prepare-entry";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import type { ClosingRecord } from "@backend/types/closing";
import type { ActionContext, AuditEntry, WriteContext } from "@backend/types/context";
import type { DayBalance } from "@backend/types/ledger";
import { loadClosing } from "./load-closing";

/** Every check before a day is locked for good. Returns the day's live numbers and all days still open. */
async function requireLockable(tx: Transaction, closing: ClosingRecord, input: LockClosingRequest): Promise<{ day: DayBalance; days: DayBalance[] }> {
  const days = await listOpenDays(tx);
  const day = days.find((item) => item.businessDate === closing.businessDate);
  const latest = closing.submissions.at(-1);
  if (closing.status === "locked" || !day) throw appError("conflict", "This day is already closed.");
  if (days[0].businessDate < day.businessDate) {
    throw appError("conflict", `Close ${formatBusinessDate(days[0].businessDate)} first. Days are closed in order.`);
  }
  const stage = getLifecycle(closing, day);
  if (stage === "open" || !latest) throw appError("conflict", "The cash for this day hasn't been counted yet.");
  if (stage === "recount_required") throw appError("conflict", "Count the cash again before closing this day.");
  if (input.reviewedRevisionNumber !== latest.revisionNumber || input.reviewedExpectedPaise !== day.expectedPaise) {
    throw appError("conflict", `Something changed since you reviewed this day. The expected cash is ${formatINR(day.expectedPaise)}. Check it again.`);
  }
  if (input.verifiedPaise !== latest.countedPaise && !input.verifiedDiffersReason) {
    throw invalidInput("Explain why your count differs from the submitted count.");
  }
  if (input.verifiedPaise !== day.expectedPaise && !input.adjustmentReason) {
    throw invalidInput("Give a reason for the cash shortage or excess.");
  }
  const waiting = await countPendingRequests(tx, day.businessDate);
  if (waiting > 0) {
    throw appError("conflict", `Approve or reject ${waiting === 1 ? "the correction request" : `the ${waiting} correction requests`} for this day first. Nothing can be fixed after closing.`);
  }
  return { day, days };
}

/** A shortage or excess becomes one signed entry, so the books match the drawer. */
async function insertAdjustment({ tx, actor, now }: WriteContext, businessDate: string, amountPaise: number, reason: string | undefined) {
  return insertTransaction(tx, {
    referenceCode: await nextReferenceCode(tx, "CT-ADJ"), businessDate, recordedAt: now, type: "adjustment", amountPaise,
    actorId: actor.id, recordedById: actor.id, actorName: actor.name, remarks: reason,
  });
}

export function lockClosing(ctx: ActionContext, closingId: string, input: LockClosingRequest, idempotencyKey: string | null): Promise<ClosingFinalizationResult> {
  const { verifiedPaise, verifiedDiffersReason, adjustmentReason } = input;
  return runLedgerWrite(ctx, {
    action: "lock_closing",
    idempotencyKey,
    payload: { closingId, verifiedPaise, verifiedDiffersReason, adjustmentReason },
    write: async (write) => {
      const { tx, actor, now } = write;
      const closing = await findClosing(tx, closingId);
      if (!closing) throw notFound("Closing");
      const { day, days } = await requireLockable(tx, closing, input);
      const { businessDate, expectedPaise, openingPaise } = day;
      const adjustmentPaise = verifiedPaise - expectedPaise;
      requireEnoughCash(days.filter((item) => item.businessDate > businessDate), businessDate, adjustmentPaise);

      // The adjustment goes in while the day is still submitted; the database checks the two agree.
      const adjustment = adjustmentPaise === 0 ? null : await insertAdjustment(write, businessDate, adjustmentPaise, adjustmentReason);
      await lockDay(tx, closingId, {
        openingPaise, expectedPaise, verifiedCountPaise: verifiedPaise, countOverrideReason: verifiedDiffersReason,
        adjustmentReason: adjustment ? adjustmentReason : undefined, verifiedById: actor.id, verifiedByName: actor.name, verifiedAt: now,
      });

      const entries: AuditEntry[] = [
        {
          action: "closing_verified_locked", entityType: "closing", entityId: closingId, entityLabel: businessDate, businessDate,
          before: { countedPaise: closing.submissions.at(-1)?.countedPaise, expectedPaise },
          after: { verifiedCountPaise: verifiedPaise, adjustmentPaise }, reason: verifiedDiffersReason,
        },
      ];
      if (adjustment) {
        entries.push({
          action: "closing_adjustment_created", entityType: "transaction", entityId: adjustment.id, entityLabel: adjustment.referenceCode, businessDate,
          after: { amountPaise: adjustmentPaise }, reason: adjustmentReason,
        });
      }
      await writeAudit(write, entries);
      await auditMovedOpenings(write, {
        days, fromDate: businessDate, deltaPaise: adjustmentPaise, reason: adjustmentReason ?? "", sourceReference: adjustment?.referenceCode ?? "",
      });
      return { resultId: closingId };
    },
    load: async (tx, id) => {
      const { closing, sharedCounter, adjustmentTransaction } = await loadClosing(tx, id, ctx.actor);
      const later = adjustmentTransaction ? (await listOpenDays(tx)).filter((day) => day.businessDate > closing.businessDate) : [];
      return { closing, sharedCounter, adjustmentTransaction, affectedCarryForwardDates: later.map((day) => day.businessDate) };
    },
  });
}
