import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { AdminClosingRecordView, DailyClosing } from "@shared/types/closing";
import type { AdminSafeTransaction } from "@shared/types/transaction";
import type { ClosingRecord, SubmissionRecord } from "../types/closing";
import type { DayBalance } from "../types/ledger";
import { getLifecycle, isCountStale, STALE_REASON } from "./closing-stage";

export interface ClosingFacts {
  businessDate: string;
  /** Null on a quiet day. */
  closing: ClosingRecord | null;
  /** Live numbers, for a day that isn't locked. */
  day: DayBalance | undefined;
  counter: SharedCounterSnapshot;
  adjustment: AdminSafeTransaction | null;
  openingMove: { at: string; beforePaise: number; afterPaise: number; sourceDate: string; reason: string } | undefined;
}

const toRevision = (row: SubmissionRecord) => ({
  revisionNumber: row.revisionNumber, submittedByUserId: row.submittedById, submittedByName: row.submittedByName, submittedByRole: row.submittedByRole,
  submittedAt: row.submittedAt, expectedBalanceSnapshotPaise: row.expectedPaise, actualCountedPaise: row.countedPaise,
  differencePaise: row.countedPaise - row.expectedPaise, remarks: row.remarks ?? undefined, recountReasonRequested: row.recount?.reason,
});

/** A day's closing as the owner sees it, reasons included. Never send this to staff. */
export function toDailyClosing(facts: ClosingFacts): DailyClosing {
  const { closing, day, counter, adjustment, openingMove } = facts;
  const latest = closing?.submissions.at(-1);
  const locked = closing?.locked;
  const expected = locked?.expectedPaise ?? counter.sharedCashBalancePaise;
  const isStale = isCountStale(closing, day);
  return {
    id: closing?.id ?? "",
    businessDate: facts.businessDate,
    version: closing?.version ?? 1,
    status: closing?.status ?? "open",
    openingBalancePaise: counter.openingBalancePaise,
    expectedClosingPaise: expected,
    actualCountedPaise: latest?.countedPaise ?? null,
    differencePaise: latest ? latest.countedPaise - latest.expectedPaise : null,
    adjustmentPaise: locked?.adjustmentPaise ?? null,
    adjustmentReason: locked?.adjustmentReason ?? undefined,
    submittedByUserId: latest?.submittedById ?? null,
    submittedAt: latest?.submittedAt ?? null,
    verifiedByUserId: locked?.verifiedById ?? null,
    verifiedAt: locked?.verifiedAt ?? null,
    remarks: latest?.remarks ?? undefined,
    recountRequested: getLifecycle(closing, day) === "recount_required",
    recountRequest: latest?.recount
      ? { requestedByUserId: latest.recount.requestedById, requestedByName: latest.recount.requestedByName, requestedAt: latest.recount.requestedAt, reason: latest.recount.reason }
      : null,
    submissionRevisions: closing?.submissions.map(toRevision) ?? [],
    currentRevisionNumber: latest?.revisionNumber,
    staleExpectedBalanceFlag: isStale,
    staleReason: isStale ? STALE_REASON : undefined,
    verifiedCountPaise: locked?.verifiedCountPaise ?? null,
    verifiedDifferencePaise: locked?.adjustmentPaise ?? null,
    verifiedPhysicalCashConfirmed: Boolean(locked),
    verifiedCountOverrideReason: locked?.countOverrideReason ?? undefined,
    adjustmentTransactionId: adjustment?.id ?? null,
    adjustmentReferenceCode: adjustment?.referenceCode ?? null,
    finalClosingBalancePaise: locked?.verifiedCountPaise ?? null,
    openingReconciliation: openingMove
      ? {
          reconciledAt: openingMove.at, sourceClosingDate: openingMove.sourceDate, previousOpeningPaise: openingMove.beforePaise,
          reconciledOpeningPaise: openingMove.afterPaise, deltaPaise: openingMove.afterPaise - openingMove.beforePaise, reason: openingMove.reason,
        }
      : null,
  };
}

export function buildClosingView(facts: ClosingFacts, around: { today: string; blockingEarlierDates: readonly string[]; nextDate: string }): AdminClosingRecordView {
  const closing = toDailyClosing(facts);
  return {
    closing,
    lifecycle: getLifecycle(facts.closing, facts.day),
    counterSnapshot: facts.counter,
    submittedByName: facts.closing?.submissions.at(-1)?.submittedByName ?? null,
    verifiedByName: facts.closing?.locked?.verifiedByName ?? null,
    linkedAdjustment: facts.adjustment,
    negativeExpectedBalance: false,
    blockingEarlierDates: around.blockingEarlierDates,
    canFinalizeChronologically: around.blockingEarlierDates.length === 0,
    isMissedUnclosedDay: facts.businessDate < around.today && closing.status === "open",
    nextCarryForwardDate: around.nextDate,
    nextCarryForwardPreviewPaise: facts.counter.sharedCashBalancePaise,
  };
}
