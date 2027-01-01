import type { ServiceResult } from "@shared/types/service-result";

export interface AuthorizedReceiptPayload {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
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
