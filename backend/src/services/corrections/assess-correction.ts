import "server-only";
import { hashContent } from "@backend/core/hash";
import { notFound } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { correctionDeltas, requireCorrectable, validateCorrectedFields, type CorrectionDraft } from "@backend/domain/correction-rules";
import { listOpenDays } from "@backend/queries/closing";
import { findTransaction, isBatchReferenceUsed } from "@backend/queries/transaction";
import { appError } from "@backend/core/errors";
import { readCorrectionCatalog } from "./read-catalog";

/** Everything the preview shows and the commit relies on, worked out from the same rules. */
export async function assessCorrection(tx: Transaction, originalId: string, draft: CorrectionDraft, today: string, ledgerRevision: number) {
  const original = await findTransaction(tx, originalId);
  if (!original) throw notFound("Entry");
  requireCorrectable(original);
  const catalog = await readCorrectionCatalog(tx);
  const fields = validateCorrectedFields(original, draft, catalog);
  if (fields.consolidatedReference && original.departmentId) {
    const used = await isBatchReferenceUsed(tx, {
      businessDate: original.businessDate, departmentId: original.departmentId, reference: fields.consolidatedReference, exceptTransactionId: original.id,
    });
    if (used) throw appError("duplicate_reference", "This collection reference is already recorded for this day and department.");
  }
  const days = await listOpenDays(tx);
  const day = days.find((item) => item.businessDate === original.businessDate) ?? null;
  return {
    original,
    fields,
    catalog,
    days,
    day,
    deltas: correctionDeltas(original, fields, draft.kind),
    revision: hashContent([today, original.id, draft.kind, fields, ledgerRevision]).toString("base64url"),
  };
}
