import "server-only";
import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { Transaction } from "@backend/db/client";
import { counterOn } from "@backend/domain/counter-snapshot";
import { findLockedDay, listOpenDays, readCarryForward } from "@backend/queries/closing";
import { findLastEntryTime } from "@backend/queries/transaction";

export async function readCounterSnapshot(tx: Transaction, businessDate: string): Promise<SharedCounterSnapshot> {
  const lastUpdatedAt = await findLastEntryTime(tx, businessDate);
  const locked = await findLockedDay(tx, businessDate);
  const carry = await readCarryForward(tx);
  if (!locked && businessDate < carry.firstOpenDate) {
    // A quiet day before a locked one: the cash was what the locked day before it left.
    return counterOn(businessDate, { locked, lastUpdatedAt, openDays: [], carry: await readCarryForward(tx, businessDate) });
  }
  return counterOn(businessDate, { locked, lastUpdatedAt, openDays: await listOpenDays(tx), carry });
}
