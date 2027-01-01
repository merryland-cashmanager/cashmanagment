import "server-only";
import { sql } from "drizzle-orm";
import type { Transaction } from "@backend/db/client";
import type { ClosingFacts } from "@backend/domain/closing-view";
import { counterOn } from "@backend/domain/counter-snapshot";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { listOpeningMoves } from "@backend/queries/audit";
import { listOpenDays, readCarryForward, selectLockedDays } from "@backend/queries/closing";
import { selectClosings } from "@backend/queries/closing-record";
import { listLastEntryTimes, selectTransactions } from "@backend/queries/transaction";

/** Every day with a record inside the dates, plus `alsoInclude`, newest first. One read per table. */
export async function readDays(tx: Transaction, range: { fromDate: string; toDate: string }, alsoInclude: readonly string[] = []) {
  const { fromDate, toDate } = range;
  const closings = new Map((await selectClosings(tx, sql`d.business_date between ${fromDate} and ${toDate}`)).map((closing) => [closing.businessDate, closing]));
  const locked = new Map(
    (await selectLockedDays(tx, sql`d.business_date between ${fromDate} and ${toDate}`)).map((day) => [day.businessDate, day]),
  );
  const openDays = await listOpenDays(tx);
  const carry = await readCarryForward(tx);
  const lastEntries = await listLastEntryTimes(tx, range);
  const adjustments = new Map(
    (await selectTransactions(tx, sql`t.transaction_type = 'adjustment' and t.business_date between ${fromDate} and ${toDate}`))
      .map((row) => [row.businessDate, toAdminTransaction(row)]),
  );
  const dates = [...new Set([...closings.keys(), ...alsoInclude])].sort().reverse();
  const openingMoves = await listOpeningMoves(tx, dates);

  const facts: ClosingFacts[] = dates.map((businessDate) => ({
    businessDate,
    closing: closings.get(businessDate) ?? null,
    day: openDays.find((day) => day.businessDate === businessDate),
    counter: counterOn(businessDate, { locked: locked.get(businessDate), openDays, carry, lastUpdatedAt: lastEntries.get(businessDate) ?? null }),
    adjustment: adjustments.get(businessDate) ?? null,
    openingMove: openingMoves.get(businessDate),
  }));
  return { facts, openDays, carry };
}
