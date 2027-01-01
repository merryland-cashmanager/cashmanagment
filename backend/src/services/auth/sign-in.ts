import "server-only";
import type { Session } from "@shared/types/auth";
import { getNormalizedUsernameKey } from "@shared/utils/access-rules";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { appError } from "@backend/core/errors";
import { newPublicId } from "@backend/core/ids";
import { hashPassword, verifyPassword } from "@backend/core/password";
import { createSession, toSession } from "@backend/core/session";
import type { Database } from "@backend/db/client";
import { writeTransaction } from "@backend/db/transaction";
import { writeAudit } from "@backend/queries/audit";
import { endSession, findActorBySession } from "@backend/queries/session";
import { clearAttempts } from "@backend/queries/sign-in-attempt";
import { findUserForSignIn, lockUnchangedUser, recordSignIn } from "@backend/queries/user";
import type { Clock } from "@backend/types/context";
import { reserveAttempt } from "./reserve-attempt";

export interface SignInContext {
  db: Database;
  clock: Clock;
  ip: string;
  userAgent: string | null;
  /** The session this browser already has, if any. It ends when someone signs in again. */
  currentSessionId: string | null;
}

const refused = () => appError("unauthenticated", "Invalid username or password. Check your details and try again.");

export async function signIn(ctx: SignInContext, input: { username: string; password: string }): Promise<{ session: Session; token: string }> {
  const usernameKey = getNormalizedUsernameKey(input.username);
  await reserveAttempt(ctx.db, usernameKey, ctx.ip, ctx.clock());

  const user = await findUserForSignIn(ctx.db, usernameKey);
  const check = await verifyPassword(input.password, user?.passwordHash ?? null);
  if (!user || !check.ok) throw refused();
  const newHash = check.needsRehash ? await hashPassword(input.password) : null;

  return writeTransaction(ctx.db, async (tx) => {
    if (!(await lockUnchangedUser(tx, user.id, user.version))) throw refused();
    const now = ctx.clock();
    await clearAttempts(tx, usernameKey, ctx.ip);
    await recordSignIn(tx, user.id, now, newHash);
    if (ctx.currentSessionId) await endSession(tx, ctx.currentSessionId, now);
    const { token, sessionId } = await createSession(tx, { userId: user.id, now, ip: ctx.ip, userAgent: ctx.userAgent });
    const actor = await findActorBySession(tx, sessionId, now);
    if (!actor) throw refused();
    await writeAudit(
      { tx, actor, now, today: getCurrentBusinessDateIST(now), correlationId: newPublicId(), ip: ctx.ip },
      [{ action: "login", entityType: "session", entityId: sessionId }],
    );
    return { session: toSession(actor), token };
  });
}
