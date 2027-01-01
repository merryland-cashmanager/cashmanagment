import "server-only";
import { sql } from "drizzle-orm";
import type { Transaction } from "@backend/db/client";
import type { ClosingFacts } from "@backend/domain/closing-view";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { listOpeningMoves } from "@backend/queries/audit";
import { listOpenDays } from "@backend/queries/closing";
import { findClosingByDate } from "@backend/queries/closing-record";
import { selectTransactions } from "@backend/queries/transaction";
import { readCounterSnapshot } from "./read-counter-snapshot";

/** Everything recorded about closing one day. */
export async function readClosingFacts(tx: Transaction, businessDate: string): Promise<ClosingFacts> {
  const [adjustment] = await selectTransactions(tx, sql`t.business_date = ${businessDate} and t.transaction_type = 'adjustment'`);
  return {
    businessDate,
    closing: await findClosingByDate(tx, businessDate),
    day: (await listOpenDays(tx)).find((day) => day.businessDate === businessDate),
    counter: await readCounterSnapshot(tx, businessDate),
    adjustment: adjustment ? toAdminTransaction(adjustment) : null,
    openingMove: (await listOpeningMoves(tx, [businessDate])).get(businessDate),
  };
}
