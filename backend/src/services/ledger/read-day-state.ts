import "server-only";
import { sql } from "drizzle-orm";
import { addDaysToBusinessDate } from "@shared/utils/dates";
import type { Transaction } from "@backend/db/client";
import { withDay } from "@backend/domain/balance";
import type { DayState } from "@backend/domain/operational-status";
import { listOpenDays, readCarryForward } from "@backend/queries/closing";
import { selectClosings } from "@backend/queries/closing-record";

export async function readDayState(tx: Transaction, today: string): Promise<DayState> {
  const open = await listOpenDays(tx);
  const carry = await readCarryForward(tx);
  const yesterday = addDaysToBusinessDate(today, -1);
  return {
    today,
    // Once today is locked there is nothing open to add.
    days: today < carry.firstOpenDate ? open : withDay(open, carry, today),
    closings: await selectClosings(tx, sql`(d.status <> 'locked' or d.business_date in (${today}, ${yesterday}))`),
  };
}
