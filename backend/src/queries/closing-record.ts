import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { UserRole } from "@shared/types/auth";
import type { Transaction } from "../db/client";
import type { ClosingRecord, SubmissionRecord } from "../types/closing";
import { toIso } from "./values";

type ClosingRow = {
  id: string; business_date: string; status: ClosingRecord["status"]; version: number; opening_paise: number; expected_paise: number;
  verified_count_paise: number; adjustment_paise: number; adjustment_reason: string | null; count_override_reason: string | null;
  verified_by_id: string; verified_by_name: string; verified_at: string;
};
type SubmissionRow = {
  closing_id: string; revision_number: number; submitted_by_id: string; submitted_by_name: string; submitted_by_role: UserRole; submitted_at: string;
  opening_paise: number; cash_in_paise: number; expense_paise: number; handover_paise: number; expected_paise: number; counted_paise: number;
  remarks: string | null; recount_by_id: string | null; recount_by_name: string; recount_requested_at: string; recount_reason: string;
};

const toSubmission = (row: SubmissionRow): SubmissionRecord => ({
  revisionNumber: row.revision_number, submittedById: row.submitted_by_id, submittedByName: row.submitted_by_name, submittedByRole: row.submitted_by_role,
  submittedAt: toIso(row.submitted_at), openingPaise: row.opening_paise, cashInPaise: row.cash_in_paise, expensePaise: row.expense_paise,
  handoverPaise: row.handover_paise, expectedPaise: row.expected_paise, countedPaise: row.counted_paise, remarks: row.remarks,
  recount: row.recount_by_id
    ? { requestedById: row.recount_by_id, requestedByName: row.recount_by_name, requestedAt: toIso(row.recount_requested_at), reason: row.recount_reason }
    : null,
});

const toClosing = (row: ClosingRow, submissions: SubmissionRecord[]): ClosingRecord => ({
  id: row.id, businessDate: row.business_date, status: row.status, version: row.version, submissions,
  locked: row.status === "locked"
    ? {
        openingPaise: row.opening_paise, expectedPaise: row.expected_paise, verifiedCountPaise: row.verified_count_paise, adjustmentPaise: row.adjustment_paise,
        adjustmentReason: row.adjustment_reason, countOverrideReason: row.count_override_reason, verifiedById: row.verified_by_id,
        verifiedByName: row.verified_by_name, verifiedAt: toIso(row.verified_at),
      }
    : null,
});

/** Closings with all their counts, newest day first. `where` may use the alias `d`. */
export async function selectClosings(tx: Transaction, where: SQL): Promise<ClosingRecord[]> {
  const { rows } = await tx.execute<ClosingRow>(sql`
    select d.public_id as id, d.business_date, d.status, d.version, d.opening_paise, d.expected_paise, d.verified_count_paise, d.adjustment_paise,
      d.adjustment_reason, d.count_override_reason, v.public_id as verified_by_id, d.verified_by_name, d.verified_at
    from daily_closings d left join users v on v.id = d.verified_by_user_id where ${where} order by d.business_date desc`);
  if (rows.length === 0) return [];
  const { rows: counts } = await tx.execute<SubmissionRow>(sql`
    select d.public_id as closing_id, s.revision_number, u.public_id as submitted_by_id, s.submitted_by_name, s.submitted_by_role, s.submitted_at,
      s.opening_paise, s.cash_in_paise, s.expense_paise, s.handover_paise, s.expected_paise, s.counted_paise, s.remarks,
      r.public_id as recount_by_id, r.full_name as recount_by_name, s.recount_requested_at, s.recount_reason
    from closing_submissions s join daily_closings d on d.id = s.daily_closing_id join users u on u.id = s.submitted_by_user_id
      left join users r on r.id = s.recount_requested_by_user_id
    where ${where} order by s.daily_closing_id, s.revision_number`);
  const byClosing = Map.groupBy(counts, (row) => row.closing_id);
  return rows.map((row) => toClosing(row, (byClosing.get(row.id) ?? []).map(toSubmission)));
}

export const findClosingByDate = async (tx: Transaction, businessDate: string) => (await selectClosings(tx, sql`d.business_date = ${businessDate}`))[0] ?? null;
export const findClosing = async (tx: Transaction, closingId: string) => (await selectClosings(tx, sql`d.public_id = ${closingId}`))[0] ?? null;
export const listUnlockedClosings = (tx: Transaction) => selectClosings(tx, sql`d.status <> 'locked'`);
