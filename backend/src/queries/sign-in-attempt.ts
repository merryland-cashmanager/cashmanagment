import "server-only";
import { sql } from "drizzle-orm";
import { newPublicId } from "../core/ids";
import type { Transaction } from "../db/client";

/** Locks this username-and-address pair, so guesses made at the same moment are counted one by one. */
export async function lockAttempts(tx: Transaction, usernameKey: string, ip: string, now: Date): Promise<{ failedCount: number; nextAllowedAt: Date }> {
  await tx.execute(sql`
    insert into sign_in_attempts (public_id, username_key, ip_address, next_allowed_at, last_failed_at)
    values (${newPublicId()}, ${usernameKey}, ${ip}, to_timestamp(0), ${now}) on conflict (username_key, ip_address) do nothing`);
  const { rows } = await tx.execute<{ failed_count: number; next_allowed_at: string }>(sql`
    select failed_count, next_allowed_at from sign_in_attempts where username_key = ${usernameKey} and ip_address = ${ip} for update`);
  return { failedCount: rows[0].failed_count, nextAllowedAt: new Date(rows[0].next_allowed_at) };
}

export async function countAttempt(
  tx: Transaction,
  attempt: { usernameKey: string; ip: string; now: Date; failedCount: number; nextAllowedAt: Date | null },
): Promise<void> {
  await tx.execute(sql`
    update sign_in_attempts set failed_count = ${attempt.failedCount}, last_failed_at = ${attempt.now},
      next_allowed_at = coalesce(${attempt.nextAllowedAt}::timestamptz, next_allowed_at)
    where username_key = ${attempt.usernameKey} and ip_address = ${attempt.ip}`);
}

export async function clearAttempts(tx: Transaction, usernameKey: string, ip: string): Promise<void> {
  await tx.execute(sql`delete from sign_in_attempts where username_key = ${usernameKey} and ip_address = ${ip}`);
}

export async function deleteOldAttempts(tx: Transaction, before: Date): Promise<number> {
  const { rowCount } = await tx.execute(sql`delete from sign_in_attempts where last_failed_at < ${before}`);
  return rowCount ?? 0;
}
