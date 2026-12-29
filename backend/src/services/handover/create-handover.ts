import "server-only";
import type { CreateHandoverRequest } from "@shared/contracts/handover";
import type { HandoverCommitResult } from "@shared/types/transaction";
import { formatINR } from "@shared/utils/money";
import { appError, invalidInput } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { requireEnoughCash, requireOpenDay } from "@backend/domain/balance";
import { SHARED_COUNTER_LABEL, staffSourceLabel } from "@shared/utils/handover-sources";
import { writeAudit } from "@backend/queries/audit";
import { listDepartments } from "@backend/queries/category";
import { ensureDay } from "@backend/queries/closing";
import { findUser } from "@backend/queries/staff";
import { insertTransaction, nextReferenceCode } from "@backend/queries/transaction";
import { readEntryDays } from "@backend/services/ledger/entry-day";
import { loadAdminEntry } from "@backend/services/ledger/load-admin-entry";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import type { ActionContext } from "@backend/types/context";

async function requireSourceName(tx: Transaction, userId: string | null): Promise<string> {
  if (!userId) return SHARED_COUNTER_LABEL;
  const user = await findUser(tx, userId);
  if (user?.role !== "staff") throw invalidInput("Select who physically handed over this cash.");
  if (!user.active) throw appError("conflict", `${user.name}'s account was closed. Choose who handed over the cash again.`);
  return staffSourceLabel(user, await listDepartments(tx));
}

/** The owner takes cash out of the counter. Today only, and only what the owner just saw is there. */
export function createHandover(ctx: ActionContext, input: CreateHandoverRequest, idempotencyKey: string | null): Promise<HandoverCommitResult> {
  const { amountPaise, sourceUserId, remarks } = input;
  return runLedgerWrite(ctx, {
    action: "handover",
    idempotencyKey,
    payload: { amountPaise, sourceUserId, remarks },
    openedBusinessDate: input.openedBusinessDate,
    write: async (write) => {
      const { tx, actor, now, today } = write;
      if (input.businessDate && input.businessDate !== today) throw appError("date_rollover", "Handovers can only be recorded for today.");
      const days = await readEntryDays(tx, today);
      const { expectedPaise } = requireOpenDay(days, today);
      if (input.reviewedBalancePaise !== undefined && input.reviewedBalancePaise !== expectedPaise) {
        throw appError("conflict", `The counter now holds ${formatINR(expectedPaise)}. Review the new balance and confirm again.`);
      }
      requireEnoughCash(days, today, -amountPaise);
      const sourceName = await requireSourceName(tx, sourceUserId);
      await ensureDay(tx, today);
      const { id, referenceCode } = await insertTransaction(tx, {
        referenceCode: await nextReferenceCode(tx, "CT-HO"),
        businessDate: today,
        recordedAt: now,
        type: "handover",
        amountPaise,
        actorId: actor.id,
        recordedById: actor.id,
        actorName: actor.name,
        handoverSourceType: sourceUserId ? "staff" : "shared_counter",
        handoverSourceUserId: sourceUserId,
        handoverSourceName: sourceName,
        receivedById: actor.id,
        physicalReceiptConfirmedAt: now,
        remarks,
      });
      await writeAudit(write, [
        { action: "handover_created", entityType: "transaction", entityId: id, entityLabel: referenceCode, after: { amountPaise, sourceName } },
      ]);
      return { resultId: id };
    },
    load: loadAdminEntry,
  });
}
