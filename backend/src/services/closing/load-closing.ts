import "server-only";
import type { ClosingLifecycleStage, DailyClosing } from "@shared/types/closing";
import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { AdminSafeTransaction } from "@shared/types/transaction";
import { notFound } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { getLifecycle } from "@backend/domain/closing-stage";
import { toDailyClosing } from "@backend/domain/closing-view";
import { findClosing } from "@backend/queries/closing-record";
import { readClosingFacts } from "@backend/services/ledger/read-closing-facts";
import type { Actor } from "@backend/types/context";

export interface LoadedClosing {
  closing: DailyClosing;
  lifecycle: ClosingLifecycleStage;
  sharedCounter: SharedCounterSnapshot;
  adjustmentTransaction: AdminSafeTransaction | null;
}

export async function loadClosing(tx: Transaction, closingId: string, actor: Pick<Actor, "role">): Promise<LoadedClosing> {
  const record = await findClosing(tx, closingId);
  if (!record) throw notFound("Closing");
  const facts = await readClosingFacts(tx, record.businessDate);
  const closing = toDailyClosing(facts);
  return {
    // The reasons behind an adjustment are between the owner and the books.
    closing: actor.role === "admin" ? closing : { ...closing, adjustmentReason: undefined, verifiedCountOverrideReason: undefined, openingReconciliation: null },
    lifecycle: getLifecycle(facts.closing, facts.day),
    sharedCounter: facts.counter,
    adjustmentTransaction: actor.role === "admin" ? facts.adjustment : null,
  };
}
