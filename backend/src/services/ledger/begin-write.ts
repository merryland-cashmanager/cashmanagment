import "server-only";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { unauthenticated } from "@backend/core/errors";
import { newPublicId } from "@backend/core/ids";
import type { Transaction } from "@backend/db/client";
import { lockCounter, type CounterState } from "@backend/queries/counter";
import { findActorBySession } from "@backend/queries/session";
import type { ActionContext, WriteContext } from "@backend/types/context";

/**
 * The first steps of every write: wait for the counter, read the clock, then check the person again. Their session,
 * role or access may have changed while they waited.
 */
export async function beginWrite(ctx: ActionContext, tx: Transaction): Promise<{ write: WriteContext; counter: CounterState }> {
  const counter = await lockCounter(tx);
  const now = ctx.clock();
  const actor = await findActorBySession(tx, ctx.actor.sessionId, now);
  if (!actor || actor.role !== ctx.actor.role || actor.version !== ctx.actor.version) throw unauthenticated();
  return {
    counter,
    write: { tx, actor, now, today: getCurrentBusinessDateIST(now), ledgerRevision: counter.ledgerRevision, correlationId: newPublicId(), ip: ctx.ip },
  };
}
