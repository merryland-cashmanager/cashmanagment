import { RECEIPT_MAX_BYTES } from "@shared/utils/limits";
import type { ReceiptMimeType } from "@shared/types/transaction";

/** Largest photo a phone may hand over; it is shrunk before it is sent. */
const PICKED_MAX_BYTES = 25 * 1024 * 1024;
const LONGEST_SIDE = 2000;
const STORED_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];
const UNREADABLE = "That file could not be opened as a photo. Use a JPEG, PNG or WebP image.";

export function formatReceiptFileSize(sizeBytes: number): string {
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${Math.round(sizeBytes / 1024)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function decode(file: Blob): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file);
  } catch {
    return null;
  }
}

export async function validateReceiptAttachment(
  file: Blob & { name?: string },
): Promise<{ ok: true; mimeType: ReceiptMimeType; sizeBytes: number; fileName: string } | { ok: false; error: string }> {
  if (file.size <= 0) return { ok: false, error: "Selected receipt file is empty." };
  if (file.size > PICKED_MAX_BYTES) return { ok: false, error: `Receipt photo must be ${formatReceiptFileSize(PICKED_MAX_BYTES)} or smaller.` };
  const bitmap = await decode(file);
  if (!bitmap) return { ok: false, error: UNREADABLE };
  bitmap.close();
  const mimeType = (STORED_TYPES.includes(file.type) ? file.type : "image/jpeg") as ReceiptMimeType;
  return { ok: true, mimeType, sizeBytes: file.size, fileName: file.name?.trim() || "receipt-image" };
}

/** Makes a large or unusual photo (such as HEIC) a JPEG small enough to store. Others are sent as they are. */
export async function shrinkReceipt(file: Blob): Promise<Blob> {
  if (STORED_TYPES.includes(file.type) && file.size <= RECEIPT_MAX_BYTES / 4) return file;
  const bitmap = await decode(file);
  if (!bitmap) return file; // The server says what is wrong with it.
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const smaller = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  return smaller ?? file;
}
