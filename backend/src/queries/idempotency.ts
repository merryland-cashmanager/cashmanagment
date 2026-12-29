import "server-only";
import { sql } from "drizzle-orm";
import { newPublicId } from "../core/ids";
import type { Transaction } from "../db/client";
import { userIdOf } from "./internal-ids";

export async function findSavedRequest(tx: Transaction, actorId: string, key: string): Promise<{ requestHash: Buffer; resultId: string } | null> {
  const { rows } = await tx.execute<{ request_hash: Buffer; result_public_id: string }>(sql`
    select request_hash, result_public_id from idempotency_keys where actor_user_id = ${userIdOf(actorId)} and key = ${key}`);
  return rows[0] ? { requestHash: rows[0].request_hash, resultId: rows[0].result_public_id } : null;
}

export async function saveRequest(
  tx: Transaction,
  request: { actorId: string; key: string; action: string; requestHash: Buffer; resultId: string; now: Date },
): Promise<void> {
  await tx.execute(sql`
    insert into idempotency_keys (public_id, actor_user_id, key, action, request_hash, result_public_id, created_at)
    values (${newPublicId()}, ${userIdOf(request.actorId)}, ${request.key}, ${request.action}, ${request.requestHash}, ${request.resultId}, ${request.now})`);
}

export async function deleteOldRequests(tx: Transaction, before: Date): Promise<number> {
  const { rowCount } = await tx.execute(sql`delete from idempotency_keys where created_at < ${before}`);
  return rowCount ?? 0;
}
