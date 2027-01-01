import "server-only";
import { appError, invalidInput } from "@backend/core/errors";
import { hashContent } from "@backend/core/hash";
import type { Transaction } from "@backend/db/client";
import { writeTransaction } from "@backend/db/transaction";
import { bumpLedgerRevision } from "@backend/queries/counter";
import { findSavedRequest, saveRequest } from "@backend/queries/idempotency";
import type { ActionContext, WriteContext } from "@backend/types/context";
import { beginWrite } from "./begin-write";

export interface LedgerWrite<T> {
  action: string;
  idempotencyKey: string | null;
  /** What the person asked for. Leave out anything that changes on a retry, such as review stamps. */
  payload: unknown;
  /** The business day the form was opened on. */
  openedBusinessDate?: string;
  write: (write: WriteContext) => Promise<{ resultId: string }>;
  load: (tx: Transaction, resultId: string) => Promise<T>;
}

/**
 * The one way to change the ledger. Everything happens in one database transaction, in this order: lock the counter,
 * read the clock, check the person again, look for an earlier identical request, check the day, write, count it.
 */
export function runLedgerWrite<T extends object>(ctx: ActionContext, request: LedgerWrite<T>): Promise<T & { wasIdempotentReplay: boolean }> {
  const { idempotencyKey: key, action } = request;
  if (!key || key.length < 8 || key.length > 100) throw invalidInput("Missing submission key. Reload the page and try again.");
  const requestHash = hashContent([action, request.payload]);

  return writeTransaction(ctx.db, async (tx) => {
    const { write } = await beginWrite(ctx, tx);

    // Before the date check: a retry just after midnight must still find what was saved.
    const saved = await findSavedRequest(tx, write.actor.id, key);
    if (saved) {
      if (!saved.requestHash.equals(requestHash)) {
        throw appError("duplicate_submission", "This was already saved with different details. Check today's entries before saving again.");
      }
      return { ...(await request.load(tx, saved.resultId)), wasIdempotentReplay: true };
    }
    if (request.openedBusinessDate !== undefined && request.openedBusinessDate !== write.today) {
      throw appError("date_rollover", "The business day changed while this was open. Reload the page and check the date.");
    }

    const { resultId } = await request.write(write);
    await saveRequest(tx, { actorId: write.actor.id, key, action, requestHash, resultId, now: write.now });
    await bumpLedgerRevision(tx);
    return { ...(await request.load(tx, resultId)), wasIdempotentReplay: false };
  });
}
