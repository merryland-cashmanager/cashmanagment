import "server-only";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import type { ReceiptMimeType } from "@shared/types/transaction";
import { appError, notFound } from "@backend/core/errors";
import { readSnapshot } from "@backend/db/transaction";
import { findReceiptOf } from "@backend/queries/receipt";
import { requireVisibleEntry } from "@backend/services/ledger/get-transaction";
import type { ActionContext } from "@backend/types/context";

export async function getReceipt(ctx: ActionContext, transactionId: string): Promise<{ bytes: Uint8Array; mimeType: ReceiptMimeType; fileName: string }> {
  const today = getCurrentBusinessDateIST(ctx.clock());
  const receipt = await readSnapshot(ctx.db, async (tx) => {
    await requireVisibleEntry(tx, ctx.actor, transactionId, today);
    return findReceiptOf(tx, transactionId);
  });
  if (!receipt) throw notFound("Receipt");
  const bytes = await ctx.storage.get(receipt.objectKey).catch(() => {
    throw appError("receipt_storage_failed", "The photo can't be opened right now. Try again in a moment.");
  });
  if (!bytes) throw notFound("Receipt photo");
  return { bytes, mimeType: receipt.mimeType, fileName: receipt.fileName };
}
