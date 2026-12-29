import { callApi } from "@/services/http-client";
import { shrinkReceipt } from "@/lib/receipt";
import type { ServiceResult } from "@shared/types/service-result";

export interface AuthorizedReceiptPayload {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
}

// Keyed by the chosen file, so a retried save sends the same photo id and isn't seen as a different request.
const uploaded = new WeakMap<File, string>();

export async function uploadReceipt(file: File): Promise<ServiceResult<string>> {
  const known = uploaded.get(file);
  if (known) return { ok: true, data: known };
  const photo = await shrinkReceipt(file);
  const result = await callApi<{ receiptId: string }>("POST", "/api/receipts", {
    bytes: photo,
    headers: { "x-file-name": encodeURIComponent(file.name) },
  });
  if (!result.ok) return { ok: false, error: { code: "receipt_storage_failed", message: result.error.message } };
  uploaded.set(file, result.data.receiptId);
  return { ok: true, data: result.data.receiptId };
}

export async function getAuthorizedReceipt(transactionId: string, attachmentId = ""): Promise<ServiceResult<AuthorizedReceiptPayload>> {
  const unavailable = (message: string): ServiceResult<never> => ({ ok: false, error: { code: "unavailable", message } });
  try {
    const response = await fetch(`/api/transactions/${transactionId}/receipt`, { cache: "no-store" });
    if (!response.ok) {
      const answer = await response.json().catch(() => null);
      return answer?.error ? { ok: false, error: answer.error } : unavailable("Unable to load receipt image.");
    }
    const blob = await response.blob();
    const name = /filename\*=UTF-8''([^;]+)/.exec(response.headers.get("content-disposition") ?? "")?.[1];
    return {
      ok: true,
      data: { attachmentId, fileName: name ? decodeURIComponent(name) : "receipt", mimeType: blob.type, sizeBytes: blob.size, blob },
    };
  } catch {
    return unavailable("Unable to load receipt image.");
  }
}
