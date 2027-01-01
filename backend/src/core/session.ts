import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Session, UserRole } from "@shared/types/auth";
import { buildAvatarInitials, buildStaffDisplayLabel } from "@shared/utils/access-rules";
import type { Database, Transaction } from "../db/client";
import { extendSession, findActorByToken, insertSession } from "../queries/session";
import { findUserRole } from "../queries/user";
import type { Actor } from "../types/context";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const TOUCH_INTERVAL = 10 * 60_000;
export const SESSION_LIFETIME = 30 * DAY;
const idleLimit = (role: UserRole) => (role === "admin" ? 7 * DAY : 12 * HOUR);

const hashToken = (token: string) => createHash("sha256").update(token).digest();

/** Starts a session. The random token goes into the cookie; the database keeps only its hash. */
export async function createSession(
  tx: Transaction,
  input: { userId: string; now: Date; ip: string | null; userAgent: string | null },
): Promise<{ token: string; sessionId: string }> {
  const token = randomBytes(32).toString("base64url");
  const role = await findUserRole(tx, input.userId);
  const sessionId = await insertSession(tx, {
    ...input,
    tokenHash: hashToken(token),
    idleExpiresAt: new Date(input.now.getTime() + idleLimit(role)),
    absoluteExpiresAt: new Date(input.now.getTime() + SESSION_LIFETIME),
  });
  return { token, sessionId };
}

export const loadActor = (db: Database, token: string, now: Date): Promise<Actor | null> => findActorByToken(db, hashToken(token), now);

/** Activity keeps a session alive. Written at most every 10 minutes, so most requests cost no write. */
export async function touchSession(db: Database, actor: Actor, now: Date): Promise<void> {
  if (now.getTime() - new Date(actor.lastSeenAt).getTime() < TOUCH_INTERVAL) return;
  await extendSession(db, actor.sessionId, now, new Date(now.getTime() + idleLimit(actor.role)));
}

/** The session as the browser sees it. */
export function toSession(actor: Actor): Session {
  return {
    user: {
      id: actor.id,
      username: actor.username,
      name: actor.name,
      displayLabel: actor.role === "admin" ? "Owner / Admin" : buildStaffDisplayLabel(actor.name, actor.departmentCode),
      role: actor.role,
      departmentId: actor.departmentId,
      active: true,
      avatarInitials: buildAvatarInitials(actor.name),
      sessionVersion: actor.version,
    },
    signedInAt: actor.signedInAt,
    sessionVersion: actor.version,
  };
}
