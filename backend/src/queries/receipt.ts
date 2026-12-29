import "server-only";
import { sql } from "drizzle-orm";
import type { ReceiptMimeType } from "@shared/types/transaction";
import { newPublicId } from "../core/ids";
import type { Database, Transaction } from "../db/client";
import { transactionIdOf, userIdOf } from "./internal-ids";

export async function insertReceipt(
  db: Database,
  receipt: { uploadedById: string; objectKey: string; fileName: string; mimeType: ReceiptMimeType; sizeBytes: number; sha256: Buffer; now: Date },
): Promise<string> {
  const id = newPublicId();
  await db.execute(sql`
    insert into receipts (public_id, uploaded_by_user_id, object_key, file_name, mime_type, size_bytes, sha256, created_at)
    values (${id}, ${userIdOf(receipt.uploadedById)}, ${receipt.objectKey}, ${receipt.fileName}, ${receipt.mimeType}, ${receipt.sizeBytes}, ${receipt.sha256}, ${receipt.now})`);
  return id;
}

/** True when this person uploaded it and no entry uses it yet. */
export async function isReceiptFree(tx: Transaction, receiptId: string, uploaderId: string): Promise<boolean> {
  const { rows } = await tx.execute(sql`
    select 1 from receipts r where r.public_id = ${receiptId} and r.uploaded_by_user_id = ${userIdOf(uploaderId)}
      and not exists (select 1 from cash_transactions t where t.receipt_id = r.id)`);
  return rows.length === 1;
}

export interface StoredReceipt extends Record<string, unknown> {
  objectKey: string;
  fileName: string;
  mimeType: ReceiptMimeType;
}

export async function findReceiptOf(tx: Transaction, transactionId: string): Promise<StoredReceipt | null> {
  const { rows } = await tx.execute<StoredReceipt>(sql`
    select r.object_key as "objectKey", r.file_name as "fileName", r.mime_type as "mimeType" from cash_transactions t join receipts r on r.id = t.receipt_id
    where t.id = ${transactionIdOf(transactionId)}`);
  return rows[0] ?? null;
}

/** Removes uploads no entry ever used and returns their storage keys, so the files can go next. */
export async function deleteUnusedReceipts(tx: Transaction, uploadedBefore: Date): Promise<string[]> {
  const { rows } = await tx.execute<{ object_key: string }>(sql`
    delete from receipts r where r.created_at < ${uploadedBefore} and not exists (select 1 from cash_transactions t where t.receipt_id = r.id)
    returning r.object_key`);
  return rows.map((row) => row.object_key);
}
