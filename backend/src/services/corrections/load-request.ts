import "server-only";
import type { CorrectionRequest } from "@shared/types/correction";
import { notFound } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { listCategories } from "@backend/queries/category";
import { findRequest } from "@backend/queries/correction";
import { findTransaction } from "@backend/queries/transaction";
import { toRequestView } from "./to-request-view";

export async function loadRequest(tx: Transaction, requestId: string): Promise<{ request: CorrectionRequest }> {
  const request = await findRequest(tx, requestId);
  const original = request && (await findTransaction(tx, request.transactionId));
  if (!request || !original) throw notFound("Correction request");
  return { request: toRequestView(request, original, await listCategories(tx)) };
}
