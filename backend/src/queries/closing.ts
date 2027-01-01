import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { UserRole } from "@shared/types/auth";
import { addDaysToBusinessDate } from "@shared/utils/dates";
import { newPublicId } from "../core/ids";
import type { Transaction } from "../db/client";
import type { CarryForward, DayBalance, LockedDay } from "../types/ledger";
import { readCounter } from "./counter";
import { closingIdOf, userIdOf } from "./internal-ids";

/** Every day with entries that isn't locked, oldest first, with live totals. */
export async function listOpenDays(tx: Transaction): Promise<DayBalance[]> {
  const { rows } = await tx.execute<DayBalance & Record<string, unknown>>(sql`
    select business_date as "businessDate", status, opening_paise as "openingPaise", cash_in_paise as "cashInPaise",
           expense_paise as "expensePaise", handover_paise as "handoverPaise", expected_paise as "expectedPaise"
    from open_day_balances order by business_date`);
  return rows;
}

/** The last locked count (before a date, when given), or the clinic's first opening cash when there is none. */
export async function readCarryForward(tx: Transaction, before?: string): Promise<CarryForward> {
  const { rows } = await tx.execute<{ day: string; paise: number }>(sql`
    select business_date as day, verified_count_paise as paise from daily_closings
    where status = 'locked' ${before ? sql`and business_date < ${before}` : sql``} order by business_date desc limit 1`);
  if (rows[0]) return { paise: rows[0].paise, firstOpenDate: addDaysToBusinessDate(rows[0].day, 1) };
  const counter = await readCounter(tx);
  return { paise: counter.openingBalancePaise, firstOpenDate: counter.openingBusinessDate };
}

/** A day gets its row with its first entry or count. Quiet days have none and need no closing. */
export async function ensureDay(tx: Transaction, businessDate: string): Promise<void> {
  await tx.execute(sql`
    insert into daily_closings (public_id, business_date)
    select ${newPublicId()}, ${businessDate}::date where not exists (select 1 from daily_closings where business_date = ${businessDate}::date)`);
}

/** Locked days with their totals per kind of entry. `where` may use the alias `d`. */
export async function selectLockedDays(tx: Transaction, where: SQL): Promise<LockedDay[]> {
  const { rows } = await tx.execute<LockedDay & Record<string, unknown>>(sql`
    select d.business_date as "businessDate", d.opening_paise as "openingPaise", d.expected_paise as "expectedPaise",
      d.adjustment_paise as "adjustmentPaise", d.verified_count_paise as "verifiedCountPaise",
      coalesce(sum(t.amount_paise) filter (where t.transaction_type = 'cash_in'), 0)::bigint as "cashInPaise",
      coalesce(sum(t.amount_paise) filter (where t.transaction_type = 'expense'), 0)::bigint as "expensePaise",
      coalesce(sum(t.amount_paise) filter (where t.transaction_type = 'handover'), 0)::bigint as "handoverPaise"
    from daily_closings d left join cash_transactions t on t.business_date = d.business_date
    where d.status = 'locked' and ${where} group by d.id order by d.business_date`);
  return rows;
}

export const findLockedDay = async (tx: Transaction, businessDate: string) => (await selectLockedDays(tx, sql`d.business_date = ${businessDate}`))[0] ?? null;

/** Every day with a record up to this date, newest first. Dates only, so it stays small for years. */
export async function listRecordedDates(tx: Transaction, upTo: string): Promise<string[]> {
  const { rows } = await tx.execute<{ day: string }>(sql`select business_date as day from daily_closings where business_date <= ${upTo} order by business_date desc`);
  return rows.map((row) => row.day);
}

/** The next day after this one that has any activity. */
export async function findNextDay(tx: Transaction, businessDate: string): Promise<string | null> {
  const { rows } = await tx.execute<{ day: string | null }>(sql`select min(business_date) as day from daily_closings where business_date > ${businessDate}`);
  return rows[0]?.day ?? null;
}

export interface NewSubmission {
  closingId: string;
  revisionNumber: number;
  submittedById: string;
  submittedByName: string;
  submittedByRole: UserRole;
  submittedAt: Date;
  day: DayBalance;
  countedPaise: number;
  remarks: string | undefined;
}

/** Saves one physical count and closes the day for new entries. */
export async function insertSubmission(tx: Transaction, count: NewSubmission): Promise<void> {
  const { day } = count;
  await tx.execute(sql`
    insert into closing_submissions (public_id, daily_closing_id, revision_number, submitted_by_user_id, submitted_by_name, submitted_by_role, submitted_at,
      opening_paise, cash_in_paise, expense_paise, handover_paise, expected_paise, counted_paise, remarks)
    values (${newPublicId()}, ${closingIdOf(count.closingId)}, ${count.revisionNumber}, ${userIdOf(count.submittedById)}, ${count.submittedByName}, ${count.submittedByRole},
      ${count.submittedAt}, ${day.openingPaise}, ${day.cashInPaise}, ${day.expensePaise}, ${day.handoverPaise}, ${day.expectedPaise}, ${count.countedPaise}, ${count.remarks ?? null})`);
  await tx.execute(sql`update daily_closings set status = 'submitted', version = version + 1 where public_id = ${count.closingId}`);
}

/** Keeps the reason with the count, then opens the day again so mistakes can be fixed before the next count. */
export async function saveRecountRequest(tx: Transaction, closingId: string, revisionNumber: number, request: { byId: string; at: Date; reason: string }): Promise<void> {
  await tx.execute(sql`
    update closing_submissions set recount_requested_by_user_id = ${userIdOf(request.byId)}, recount_requested_at = ${request.at}, recount_reason = ${request.reason}
    where daily_closing_id = ${closingIdOf(closingId)} and revision_number = ${revisionNumber}`);
  await tx.execute(sql`update daily_closings set status = 'open', version = version + 1 where public_id = ${closingId}`);
}

export interface DayLock {
  openingPaise: number;
  expectedPaise: number;
  verifiedCountPaise: number;
  adjustmentReason: string | undefined;
  countOverrideReason: string | undefined;
  verifiedById: string;
  verifiedByName: string;
  verifiedAt: Date;
}

/** Final: the database refuses any later change to a locked day. */
export async function lockDay(tx: Transaction, closingId: string, lock: DayLock): Promise<void> {
  await tx.execute(sql`
    update daily_closings set status = 'locked', version = version + 1, opening_paise = ${lock.openingPaise}, expected_paise = ${lock.expectedPaise},
      verified_count_paise = ${lock.verifiedCountPaise}, adjustment_paise = ${lock.verifiedCountPaise - lock.expectedPaise}, adjustment_reason = ${lock.adjustmentReason ?? null},
      count_override_reason = ${lock.countOverrideReason ?? null}, verified_by_user_id = ${userIdOf(lock.verifiedById)}, verified_by_name = ${lock.verifiedByName},
      verified_at = ${lock.verifiedAt}
    where public_id = ${closingId}`);
}
