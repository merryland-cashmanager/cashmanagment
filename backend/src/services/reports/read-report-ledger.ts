import "server-only";
import { sql } from "drizzle-orm";
import type { Transaction } from "@backend/db/client";
import { toDailyClosing } from "@backend/domain/closing-view";
import { netDeltaOf } from "@backend/domain/correction-rules";
import { balanceStart } from "@backend/domain/report/chain";
import { toReportEntry } from "@backend/domain/report/to-entry";
import { selectCorrections, selectRequests } from "@backend/queries/correction";
import { readCounter } from "@backend/queries/counter";
import { selectTransactions } from "@backend/queries/transaction";
import { readCounterSnapshot } from "@backend/services/ledger/read-counter-snapshot";
import { readDays } from "@backend/services/ledger/read-days";
import type { ReportLedger } from "@backend/types/report";

export const revisionId = (counter: { ledgerRevision: number; catalogRevision: number }) => `${counter.ledgerRevision}.${counter.catalogRevision}`;

/** Reads only the chosen dates, plus the little needed to start the running cash. */
export async function readReportLedger(tx: Transaction, range: { fromDate: string; toDate: string }): Promise<ReportLedger> {
  const { fromDate, toDate } = range;
  const counter = await readCounter(tx);
  const firstCoveredDate = counter.openingBusinessDate;
  const inRange = sql`t.business_date between ${fromDate} and ${toDate}`;
  const rows = await selectTransactions(tx, inRange);
  const corrections = await selectCorrections(tx, sql`t.business_date between ${fromDate} and ${toDate}`);
  const requests = await selectRequests(tx, sql`t.business_date between ${fromDate} and ${toDate}`);
  const { facts, openDays } = await readDays(tx, range);

  const byId = new Map(rows.map((row) => [row.id, row]));
  const correctorOf = new Map(corrections.map((correction) => [correction.originalTransactionId, correction.correctedById]));
  const balanceFrom = balanceStart({ firstCoveredDate }, range);

  return {
    snapshotRevisionId: revisionId(counter),
    firstCoveredDate,
    openingAtFromPaise: balanceFrom >= firstCoveredDate ? (await readCounterSnapshot(tx, balanceFrom)).openingBalancePaise : null,
    unlockedBeforeRange: openDays.some((day) => day.businessDate < fromDate),
    openingBalanceByDate: Object.fromEntries(facts.map((day) => [day.businessDate, day.counter.openingBalancePaise])),
    closingsByDate: Object.fromEntries(facts.filter((day) => day.closing).map((day) => [day.businessDate, toDailyClosing(day)])),
    // Oldest first: entries recorded at the same moment keep the order they were saved in.
    transactions: rows.map((row) => toReportEntry(row, correctorOf.get(row.original?.id ?? ""))).reverse(),
    correctionOperations: corrections.map((correction) => {
      const original = byId.get(correction.originalTransactionId)!;
      const { reversal, replacement } = original;
      return {
        id: correction.id, referenceCode: correction.referenceCode, kind: correction.kind, businessDate: original.businessDate,
        originalTransactionId: original.id, originalTransactionRef: original.referenceCode,
        reversalTransactionId: reversal!.id, reversalTransactionRef: reversal!.referenceCode,
        replacementTransactionId: replacement?.id ?? null, replacementTransactionRef: replacement?.referenceCode ?? null,
        correctionRequestId: correction.requestId, originalActorUserId: original.actorId,
        correctedByUserId: correction.correctedById, correctedByName: correction.correctedByName, reason: correction.reason,
        netBalanceDeltaPaise: netDeltaOf(original.type, original.amountPaise, replacement ? byId.get(replacement.id)!.amountPaise : 0),
        createdAt: correction.correctedAt,
      };
    }),
    correctionRequests: requests.map((request) => {
      const original = byId.get(request.transactionId)!;
      return {
        id: request.id, referenceCode: request.referenceCode, originalTransactionId: original.id, originalTransactionRef: original.referenceCode,
        requestedByUserId: request.requestedById, requestedByName: request.requestedByName, departmentId: original.departmentId,
        businessDate: original.businessDate, transactionType: original.type === "expense" ? "expense" : "cash_in", kind: request.kind,
        originalSnapshot: { amountPaise: original.amountPaise, categoryName: original.categoryName ?? "" }, proposedChanges: request.proposedChanges,
        reason: request.reason, status: request.status, requestedAt: request.requestedAt, resolutionReason: request.resolutionReason ?? undefined,
      };
    }),
  };
}
