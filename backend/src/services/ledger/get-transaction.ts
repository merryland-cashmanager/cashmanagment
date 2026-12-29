import "server-only";
import type { AdminSafeTransaction, StaffSafeTransaction } from "@shared/types/transaction";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { notFound } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { readSnapshot } from "@backend/db/transaction";
import { toAdminTransaction, toOwnEntry } from "@backend/domain/transaction-view";
import { findClosingByDate } from "@backend/queries/closing-record";
import { findOwnEntry, findTransaction } from "@backend/queries/transaction";
import type { ActionContext, Actor } from "@backend/types/context";
import type { TransactionRecord } from "@backend/types/ledger";

/** Staff can open only what their own list shows. Everything else looks as if it doesn't exist. */
export async function requireVisibleEntry(tx: Transaction, actor: Actor, transactionId: string, today: string): Promise<TransactionRecord> {
  const row = actor.role === "admin" ? await findTransaction(tx, transactionId) : await findOwnEntry(tx, transactionId, actor.id, today);
  if (!row) throw notFound("Entry");
  return row;
}

export function getTransaction({ db, clock, actor }: ActionContext, transactionId: string): Promise<AdminSafeTransaction | StaffSafeTransaction> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const row = await requireVisibleEntry(tx, actor, transactionId, today);
    if (actor.role === "admin") return toAdminTransaction(row);
    return toOwnEntry(row, { canRequestCorrection: (await findClosingByDate(tx, today))?.status === "open" });
  });
}
