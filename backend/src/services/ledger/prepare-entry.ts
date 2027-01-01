import "server-only";
import type { Category, Department } from "@shared/types/catalog";
import { appError, invalidInput } from "@backend/core/errors";
import { requireEnoughCash } from "@backend/domain/balance";
import { writeAudit } from "@backend/queries/audit";
import { ensureDay } from "@backend/queries/closing";
import type { AuditEntry, WriteContext } from "@backend/types/context";
import type { DayBalance } from "@backend/types/ledger";
import { readEntryDays, resolveEntryDate, reviewStamp, signedAmount, type EntryDraft } from "./entry-day";
import { requireCategoryAccess } from "./require-category-access";

export interface PreparedEntry {
  businessDate: string;
  backdateReason: string | null;
  department: Department;
  category: Category;
  /** Live numbers from before this entry. */
  days: readonly DayBalance[];
}

/** Every check a cash in or expense needs before it is written: date, access, open day, enough cash, fresh review. */
export async function prepareEntry(write: WriteContext, draft: EntryDraft & { previewRevision?: string }): Promise<PreparedEntry> {
  const { tx, actor, today } = write;
  const { department, category } = await requireCategoryAccess(tx, actor, draft.departmentId, draft.categoryId, draft.type);
  const businessDate = resolveEntryDate(actor, draft, today);
  const isEarlier = businessDate < today;
  const days = await readEntryDays(tx, businessDate);
  if (isEarlier) {
    if (!draft.previewRevision) throw invalidInput("Review what this earlier entry changes before saving.");
    if (draft.previewRevision !== reviewStamp(draft, businessDate, write.ledgerRevision)) {
      throw appError("conflict", "Something changed since you reviewed this. Review the entry again.");
    }
  }
  requireEnoughCash(days, businessDate, signedAmount(draft));
  await ensureDay(tx, businessDate);
  return { businessDate, backdateReason: isEarlier ? (draft.backdateReason?.trim() ?? null) : null, department, category, days };
}

/** An entry on an earlier day moves the opening cash of every later day. Each of those gets a line in the history. */
export async function auditMovedOpenings(
  write: WriteContext,
  move: { days: readonly DayBalance[]; fromDate: string; deltaPaise: number; reason: string; sourceReference: string },
): Promise<void> {
  if (move.deltaPaise === 0) return;
  const later = move.days.filter((day) => day.businessDate > move.fromDate);
  await writeAudit(
    write,
    later.map(
      (day): AuditEntry => ({
        action: "opening_balance_reconciled",
        entityType: "closing",
        entityId: null,
        entityLabel: day.businessDate,
        businessDate: day.businessDate,
        before: { openingPaise: day.openingPaise },
        after: { openingPaise: day.openingPaise + move.deltaPaise, sourceDate: move.fromDate, relatedReferences: [move.sourceReference] },
        reason: move.reason,
      }),
    ),
  );
}
