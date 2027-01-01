import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { appError, invalidInput } from "@backend/core/errors";
import { readSnapshot } from "@backend/db/transaction";
import { assignedCategoriesOf } from "@backend/domain/directory";
import { detectImageType } from "@backend/domain/image-type";
import { listCategories, listPermissions } from "@backend/queries/category";
import { insertReceipt } from "@backend/queries/receipt";
import type { ActionContext } from "@backend/types/context";

const MAX_NAME_LENGTH = 120;

const cleanName = (name: string) => name.replace(/\p{Cc}/gu, "").trim().slice(-MAX_NAME_LENGTH) || "receipt";

async function requireExpenseAccess({ db, actor }: ActionContext): Promise<void> {
  if (actor.role === "admin") return;
  const categories = await readSnapshot(db, async (tx) => assignedCategoriesOf(actor.id, await listCategories(tx), await listPermissions(tx, actor.id)));
  if (!categories.some((category) => category.active && category.canExpense)) throw appError("forbidden", "You don't have access to record expenses.");
}

/** Stores the photo first, then its record. A photo without an expense is removed by the daily job. */
export async function uploadReceipt(ctx: ActionContext, file: { bytes: Uint8Array; fileName: string }): Promise<{ receiptId: string }> {
  await requireExpenseAccess(ctx);
  const mimeType = detectImageType(file.bytes);
  if (!mimeType) throw invalidInput("Choose a JPEG, PNG or WebP photo.");
  const objectKey = randomUUID();
  try {
    await ctx.storage.put(objectKey, file.bytes, mimeType);
  } catch {
    throw appError("receipt_storage_failed", "The photo couldn't be stored. Try again, or save the expense without it.");
  }
  try {
    const receiptId = await insertReceipt(ctx.db, {
      uploadedById: ctx.actor.id,
      objectKey,
      fileName: cleanName(file.fileName),
      mimeType,
      sizeBytes: file.bytes.byteLength,
      sha256: createHash("sha256").update(file.bytes).digest(),
      now: ctx.clock(),
    });
    return { receiptId };
  } catch (error) {
    await ctx.storage.remove(objectKey).catch(() => undefined);
    throw error;
  }
}
