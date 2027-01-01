import "server-only";
import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { StaffSafeTransaction } from "@shared/types/transaction";
import { notFound } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { toOwnEntry } from "@backend/domain/transaction-view";
import { findTransaction } from "@backend/queries/transaction";
import { readCounterSnapshot } from "./read-counter-snapshot";

/** What the person who saved an entry gets back: their entry and the counter after it. */
export async function loadOwnEntry(tx: Transaction, transactionId: string): Promise<{ transaction: StaffSafeTransaction; sharedCounter: SharedCounterSnapshot }> {
  const row = await findTransaction(tx, transactionId);
  if (!row) throw notFound("Entry");
  return { transaction: toOwnEntry(row, { canRequestCorrection: false }), sharedCounter: await readCounterSnapshot(tx, row.businessDate) };
}
