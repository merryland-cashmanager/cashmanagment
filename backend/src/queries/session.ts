import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { DepartmentCode, UserRole } from "@shared/types/auth";
import { newPublicId } from "../core/ids";
import type { Database, Transaction } from "../db/client";
import type { Actor } from "../types/context";
import { toIso } from "./values";
import { userIdOf } from "./internal-ids";

export async function insertSession(
  tx: Transaction,
  session: { userId: string; tokenHash: Buffer; now: Date; idleExpiresAt: Date; absoluteExpiresAt: Date; ip: string | null; userAgent: string | null },
): Promise<string> {
  const publicId = newPublicId();
  await tx.execute(sql`
    insert into user_sessions (public_id, user_id, token_hash, signed_in_at, last_seen_at, idle_expires_at, absolute_expires_at, ip_address, user_agent)
    values (${publicId}, ${userIdOf(session.userId)}, ${session.tokenHash}, ${session.now}, ${session.now}, ${session.idleExpiresAt},
            ${session.absoluteExpiresAt}, ${session.ip}, ${session.userAgent})`);
  return publicId;
}

type ActorRow = {
  id: string;
  session_id: string;
  username: string;
  full_name: string;
  role: UserRole;
  version: number;
  department_id: string | null;
  department_name: string | null;
  department_code: DepartmentCode | null;
  signed_in_at: string;
  last_seen_at: string;
};

async function findActor(db: Database | Transaction, session: SQL, now: Date): Promise<Actor | null> {
  const { rows } = await db.execute<ActorRow>(sql`
    select u.public_id as id, s.public_id as session_id, u.username, u.full_name, u.role, u.version,
           d.public_id as department_id, d.name as department_name, d.code as department_code, s.signed_in_at, s.last_seen_at
    from user_sessions s join users u on u.id = s.user_id left join departments d on d.id = u.department_id
    where ${session} and s.revoked_at is null and s.idle_expires_at > ${now} and s.absolute_expires_at > ${now} and u.is_active`);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    sessionId: row.session_id,
    username: row.username,
    name: row.full_name,
    role: row.role,
    departmentId: row.department_id,
    departmentName: row.department_name,
    departmentCode: row.department_code,
    version: row.version,
    signedInAt: toIso(row.signed_in_at),
    lastSeenAt: toIso(row.last_seen_at),
  };
}

export const findActorByToken = (db: Database, tokenHash: Buffer, now: Date) => findActor(db, sql`s.token_hash = ${tokenHash}`, now);

/** Used after waiting for the counter lock: the session or the account may have ended meanwhile. */
export const findActorBySession = (tx: Transaction, sessionId: string, now: Date) => findActor(tx, sql`s.public_id = ${sessionId}`, now);

export async function extendSession(db: Database, sessionId: string, now: Date, idleExpiresAt: Date): Promise<void> {
  await db.execute(sql`update user_sessions set last_seen_at = ${now}, idle_expires_at = least(${idleExpiresAt}::timestamptz, absolute_expires_at)
    where public_id = ${sessionId} and revoked_at is null`);
}

export async function endSession(tx: Transaction, sessionId: string, now: Date): Promise<boolean> {
  const { rowCount } = await tx.execute(sql`update user_sessions set revoked_at = ${now} where public_id = ${sessionId} and revoked_at is null`);
  return Boolean(rowCount);
}

/** Signs a person out everywhere. Returns how many live sessions ended. */
export async function revokeUserSessions(tx: Transaction, userId: string, now: Date): Promise<number> {
  const { rowCount } = await tx.execute(sql`
    update user_sessions set revoked_at = ${now}
    where user_id = ${userIdOf(userId)} and revoked_at is null and idle_expires_at > ${now} and absolute_expires_at > ${now}`);
  return rowCount ?? 0;
}

export async function hasSessionAudit(tx: Transaction, sessionId: string, action: string): Promise<boolean> {
  const { rows } = await tx.execute(sql`
    select 1 from audit_logs where entity_type = 'session' and entity_public_id = ${sessionId} and action = ${action} limit 1`);
  return rows.length > 0;
}

/** Ended sessions are kept 90 days for the record, then removed. */
export async function deleteEndedSessions(tx: Transaction, endedBefore: Date): Promise<number> {
  const { rowCount } = await tx.execute(sql`
    delete from user_sessions where least(revoked_at, idle_expires_at, absolute_expires_at) < ${endedBefore}`);
  return rowCount ?? 0;
}
