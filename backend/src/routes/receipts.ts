import "server-only";
import { RECEIPT_MAX_BYTES } from "@shared/utils/limits";
import { defineRoute } from "@backend/core/define-route";
import { getReceipt } from "@backend/services/receipts/get-receipt";
import { uploadReceipt } from "@backend/services/receipts/upload-receipt";

/** The browser sends the name encoded, because headers can't carry every letter. */
function readFileName(request: Request): string {
  try {
    return decodeURIComponent(request.headers.get("x-file-name") ?? "");
  } catch {
    return "";
  }
}

const rawBody = { maxBytes: RECEIPT_MAX_BYTES, tooLarge: "The photo must be 4 MB or smaller." };

export const uploadReceiptRoute = defineRoute({ access: "signed_in", rawBody }, (ctx) =>
  uploadReceipt(ctx, { bytes: ctx.bytes, fileName: readFileName(ctx.request) }),
);

export const receiptRoute = defineRoute({ access: "signed_in" }, async (ctx) => {
  const { bytes, mimeType, fileName } = await getReceipt(ctx, ctx.params.id);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mimeType,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
