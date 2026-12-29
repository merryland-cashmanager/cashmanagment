import "server-only";
import { sql } from "drizzle-orm";
import type { UserRole } from "@shared/types/auth";
import type { Database, Transaction } from "../db/client";

export async function findUserRole(tx: Transaction, userId: string): Promise<UserRole> {
  const { rows } = await tx.execute<{ role: UserRole }>(sql`select role from users where public_id = ${userId}`);
  return rows[0].role;
}

export interface SignInUser extends Record<string, unknown> {
  id: string;
  name: string;
  passwordHash: string;
  version: number;
}

export async function findUserForSignIn(db: Database, usernameKey: string): Promise<SignInUser | null> {
  const { rows } = await db.execute<SignInUser>(sql`
    select public_id as id, full_name as name, password_hash as "passwordHash", version from users where username_key = ${usernameKey} and is_active`);
  return rows[0] ?? null;
}

/** Locks the account and confirms nothing changed since the password was checked. */
export async function lockUnchangedUser(tx: Transaction, userId: string, version: number): Promise<boolean> {
  const { rows } = await tx.execute(sql`select 1 from users where public_id = ${userId} and version = ${version} and is_active for update`);
  return rows.length === 1;
}

export async function recordSignIn(tx: Transaction, userId: string, now: Date, newPasswordHash: string | null): Promise<void> {
  await tx.execute(sql`update users set last_sign_in_at = ${now}, password_hash = coalesce(${newPasswordHash}, password_hash) where public_id = ${userId}`);
}
