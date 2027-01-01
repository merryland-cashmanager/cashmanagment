import "server-only";
import type { CreateCashInRequest } from "@shared/contracts/cash-in";
import type { CashInCommitResult } from "@shared/types/transaction";
import { invalidInput } from "@backend/core/errors";
import { writeAudit } from "@backend/queries/audit";
import { insertTransaction, nextReferenceCode } from "@backend/queries/transaction";
import { loadOwnEntry } from "@backend/services/ledger/load-own-entry";
import { auditMovedOpenings, prepareEntry } from "@backend/services/ledger/prepare-entry";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import type { ActionContext } from "@backend/types/context";

export function createCashIn(ctx: ActionContext, input: CreateCashInRequest, idempotencyKey: string | null): Promise<CashInCommitResult> {
  const { openedBusinessDate, previewRevision, ...payload } = input;
  return runLedgerWrite(ctx, {
    action: "cash_in",
    idempotencyKey,
    payload,
    openedBusinessDate,
    write: async (write) => {
      const { tx, actor, now } = write;
      const entry = await prepareEntry(write, { ...input, type: "cash_in", previewRevision });
      if (input.collectionMode === "consolidated" && !entry.category.supportsConsolidatedCollection) {
        throw invalidInput("This category doesn't take batch collections.");
      }
      const { id, referenceCode } = await insertTransaction(tx, {
        referenceCode: await nextReferenceCode(tx, "CT-IN"),
        businessDate: entry.businessDate,
        recordedAt: now,
        type: "cash_in",
        amountPaise: input.amountPaise,
        actorId: actor.id,
        recordedById: actor.id,
        actorName: actor.name,
        departmentId: entry.department.id,
        departmentName: entry.department.name,
        categoryId: entry.category.id,
        categoryName: entry.category.name,
        collectionMode: input.collectionMode,
        customerName: input.customerName,
        consolidatedReference: input.consolidatedReference,
        salesCount: input.salesCount,
        remarks: input.remarks,
        backdateReason: entry.backdateReason,
      });
      await writeAudit(write, [
        {
          action: "cash_in_created",
          entityType: "transaction",
          entityId: id,
          entityLabel: referenceCode,
          businessDate: entry.businessDate,
          after: { amountPaise: input.amountPaise, departmentName: entry.department.name, categoryName: entry.category.name, collectionMode: input.collectionMode },
          reason: entry.backdateReason,
        },
      ]);
      await auditMovedOpenings(write, {
        days: entry.days, fromDate: entry.businessDate, deltaPaise: input.amountPaise, reason: entry.backdateReason ?? "", sourceReference: referenceCode,
      });
      return { resultId: id };
    },
    load: loadOwnEntry,
  });
}
