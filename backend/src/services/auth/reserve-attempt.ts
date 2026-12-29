import "server-only";
import { appError } from "@backend/core/errors";
import type { Database } from "@backend/db/client";
import { writeTransaction } from "@backend/db/transaction";
import { countAttempt, lockAttempts } from "@backend/queries/sign-in-attempt";

const FREE_TRIES = 3;
const LONGEST_WAIT_SECONDS = 300;

/** The third wrong password starts a 2-second wait, which doubles each time up to 5 minutes. */
const waitAfter = (failures: number) => (failures < FREE_TRIES ? 0 : Math.min(2 ** (failures - FREE_TRIES + 1), LONGEST_WAIT_SECONDS));

/** Counts a guess BEFORE checking the password, so many guesses sent at once can't slip through together. */
export async function reserveAttempt(db: Database, usernameKey: string, ip: string, now: Date): Promise<void> {
  const blockedFor = await writeTransaction(db, async (tx) => {
    const { failedCount, nextAllowedAt } = await lockAttempts(tx, usernameKey, ip, now);
    const waitSeconds = Math.ceil((nextAllowedAt.getTime() - now.getTime()) / 1000);
    if (waitSeconds > 0) return waitSeconds;
    const failures = failedCount + 1;
    const delay = waitAfter(failures);
    await countAttempt(tx, { usernameKey, ip, now, failedCount: failures, nextAllowedAt: delay ? new Date(now.getTime() + delay * 1000) : null });
    return 0;
  });
  if (blockedFor > 0) throw appError("too_many_requests", `Too many tries. Wait ${blockedFor} seconds and try again.`, blockedFor);
}
