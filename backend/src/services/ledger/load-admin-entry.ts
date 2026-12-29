import "server-only";
import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { AdminSafeTransaction } from "@shared/types/transaction";
import { notFound } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { findTransaction } from "@backend/queries/transaction";
import { readCounterSnapshot } from "./read-counter-snapshot";

export async function loadAdminEntry(tx: Transaction, transactionId: string): Promise<{ transaction: AdminSafeTransaction; sharedCounter: SharedCounterSnapshot }> {
  const row = await findTransaction(tx, transactionId);
  if (!row) throw notFound("Entry");
  return { transaction: toAdminTransaction(row), sharedCounter: await readCounterSnapshot(tx, row.businessDate) };
}
