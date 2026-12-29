import "server-only";
import type { CreateExpenseRequest } from "@shared/contracts/expense";
import type { ExpenseCommitResult } from "@shared/types/transaction";
import { formatINR } from "@shared/utils/money";
import { invalidInput } from "@backend/core/errors";
import { writeAudit } from "@backend/queries/audit";
import { findNotificationId, insertNotification } from "@backend/queries/notification";
import { isReceiptFree } from "@backend/queries/receipt";
import { insertTransaction, nextReferenceCode } from "@backend/queries/transaction";
import { loadOwnEntry } from "@backend/services/ledger/load-own-entry";
import { auditMovedOpenings, prepareEntry } from "@backend/services/ledger/prepare-entry";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import type { ActionContext } from "@backend/types/context";

const eventKey = (transactionId: string) => `expense:${transactionId}`;

/** Saves the expense and the owner's alert together, so neither can exist without the other. */
export function createExpense(ctx: ActionContext, input: CreateExpenseRequest, idempotencyKey: string | null): Promise<ExpenseCommitResult> {
  const { openedBusinessDate, previewRevision, ...payload } = input;
  return runLedgerWrite(ctx, {
    action: "expense",
    idempotencyKey,
    payload,
    openedBusinessDate,
    write: async (write) => {
      const { tx, actor, now } = write;
      const { businessDate, backdateReason, department, category, days } = await prepareEntry(write, { ...input, type: "expense", previewRevision });
      if (input.receiptId && !(await isReceiptFree(tx, input.receiptId, actor.id))) {
        throw invalidInput("This receipt photo can't be used. Add the photo again.");
      }
      const { id, referenceCode } = await insertTransaction(tx, {
        referenceCode: await nextReferenceCode(tx, "CT-EX"),
        businessDate,
        recordedAt: now,
        type: "expense",
        amountPaise: input.amountPaise,
        actorId: actor.id,
        recordedById: actor.id,
        actorName: actor.name,
        departmentId: department.id,
        departmentName: department.name,
        categoryId: category.id,
        categoryName: category.name,
        purpose: input.purpose,
        recipient: input.recipient,
        receiptId: input.receiptId,
        remarks: input.remarks,
        backdateReason,
      });
      const amount = formatINR(input.amountPaise);
      const dayBefore = days.find((day) => day.businessDate === businessDate);
      await insertNotification(tx, {
        eventKey: eventKey(id),
        type: "expense_recorded",
        transactionId: id,
        createdAt: now,
        details: {
          title: `${category.name} Expense · ${amount}`,
          message: `${actor.name} (${department.name}) recorded ${amount} for ${input.purpose} (${referenceCode}).`,
          actorName: actor.name,
          actorUserId: actor.id,
          departmentId: department.id,
          departmentName: department.name,
          categoryId: category.id,
          categoryName: category.name,
          amountPaise: input.amountPaise,
          purpose: input.purpose,
          transactionRef: referenceCode,
          businessDate,
          hasReceipt: Boolean(input.receiptId),
          balanceSnapshotAtEventPaise: (dayBefore?.expectedPaise ?? 0) - input.amountPaise,
        },
      });
      await writeAudit(write, [
        {
          action: "expense_created",
          entityType: "transaction",
          entityId: id,
          entityLabel: referenceCode,
          businessDate,
          after: { amountPaise: input.amountPaise, departmentName: department.name, categoryName: category.name, hasReceipt: Boolean(input.receiptId) },
          reason: backdateReason,
        },
      ]);
      await auditMovedOpenings(write, { days, fromDate: businessDate, deltaPaise: -input.amountPaise, reason: backdateReason ?? "", sourceReference: referenceCode });
      return { resultId: id };
    },
    load: async (tx, id) => {
      const notificationId = await findNotificationId(tx, eventKey(id));
      return { ...(await loadOwnEntry(tx, id)), notificationId, notificationCreated: notificationId !== null };
    },
  });
}
