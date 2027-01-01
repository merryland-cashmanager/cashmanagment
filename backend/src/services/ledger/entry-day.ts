import "server-only";
import { isValidBusinessDate } from "@shared/utils/dates";
import { appError, invalidInput } from "@backend/core/errors";
import { hashContent } from "@backend/core/hash";
import type { Transaction } from "@backend/db/client";
import { requireOpenDay, withDay } from "@backend/domain/balance";
import { listOpenDays, readCarryForward } from "@backend/queries/closing";
import type { Actor } from "@backend/types/context";
import type { DayBalance } from "@backend/types/ledger";

export interface EntryDraft {
  type: "cash_in" | "expense";
  departmentId?: string;
  categoryId: string;
  amountPaise: number;
  businessDate?: string;
  backdateReason?: string;
}

/** The day an entry belongs to. Only the owner may pick an earlier one, and must say why. */
export function resolveEntryDate(actor: Pick<Actor, "role">, draft: Pick<EntryDraft, "businessDate" | "backdateReason">, today: string): string {
  const date = draft.businessDate ?? today;
  if (!isValidBusinessDate(date) || date > today) throw invalidInput("Choose a valid business date up to today.");
  if (date === today) return date;
  if (actor.role === "staff") throw appError("forbidden", "Staff can only record entries for today.");
  if (!draft.backdateReason?.trim()) throw invalidInput("Enter the reason for the earlier date.");
  return date;
}

/** The days this entry touches, once its own day is confirmed open. */
export async function readEntryDays(tx: Transaction, businessDate: string): Promise<DayBalance[]> {
  const days = withDay(await listOpenDays(tx), await readCarryForward(tx), businessDate);
  requireOpenDay(days, businessDate);
  return days;
}

/** Ties a review to the exact draft and ledger it was made from. */
export const reviewStamp = (draft: EntryDraft, businessDate: string, ledgerRevision: number): string =>
  hashContent([
    draft.type, draft.departmentId, draft.categoryId, draft.amountPaise, businessDate, draft.backdateReason?.trim(), ledgerRevision,
  ]).toString("base64url");

export const signedAmount = (draft: Pick<EntryDraft, "type" | "amountPaise">) => (draft.type === "cash_in" ? draft.amountPaise : -draft.amountPaise);
