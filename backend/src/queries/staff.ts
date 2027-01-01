import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { UserRole } from "@shared/types/auth";
import type { StaffCategoryAssignment } from "@shared/types/catalog";
import { newPublicId } from "../core/ids";
import type { Database, Transaction } from "../db/client";
import type { UserRecord } from "../types/catalog";
import { categoryIdOf, departmentIdOf, userIdOf } from "./internal-ids";
import { toIso } from "./values";

type UserRow = {
  id: string; username: string; name: string; role: UserRole; department_id: string | null; active: boolean; version: number;
  created_at: string; updated_at: string; created_by: string | null;
};

async function selectUsers(tx: Database | Transaction, where: SQL): Promise<UserRecord[]> {
  const { rows } = await tx.execute<UserRow>(sql`
    select u.public_id as id, u.username, u.full_name as name, u.role, d.public_id as department_id, u.is_active as active, u.version,
           u.created_at, u.updated_at, c.public_id as created_by
    from users u left join departments d on d.id = u.department_id left join users c on c.id = u.created_by_user_id
    where ${where} order by u.id`);
  return rows.map((row) => ({
    id: row.id, username: row.username, name: row.name, role: row.role, departmentId: row.department_id, active: row.active,
    version: row.version, createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at), createdById: row.created_by,
  }));
}

export const listUsers = (tx: Database | Transaction) => selectUsers(tx, sql`true`);
export const findUser = async (tx: Transaction, userId: string) => (await selectUsers(tx, sql`u.public_id = ${userId}`))[0] ?? null;

/** How many entries each person made. Reversals and closing adjustments aren't their entries. */
export async function countEntriesByUser(tx: Database | Transaction): Promise<Map<string, number>> {
  const { rows } = await tx.execute<{ id: string; entries: number }>(sql`
    select u.public_id as id, t.entries from users u join (
      select actor_user_id, count(*) as entries from cash_transactions
      where entry_role <> 'reversal' and transaction_type <> 'adjustment' group by actor_user_id) t on t.actor_user_id = u.id`);
  return new Map(rows.map((row) => [row.id, row.entries]));
}

export async function countEntriesByCategory(tx: Database | Transaction): Promise<Map<string, number>> {
  const { rows } = await tx.execute<{ id: string; entries: number }>(sql`
    select c.public_id as id, t.entries from categories c join (
      select category_id, count(*) as entries from cash_transactions
      where entry_role <> 'reversal' and category_id is not null group by category_id) t on t.category_id = c.id`);
  return new Map(rows.map((row) => [row.id, row.entries]));
}

export async function insertStaff(
  tx: Transaction,
  staff: { username: string; name: string; departmentId: string; passwordHash: string; active: boolean; createdById: string; now: Date },
): Promise<string> {
  const id = newPublicId();
  await tx.execute(sql`
    insert into users (public_id, username, full_name, role, department_id, password_hash, is_active, created_by_user_id, created_at, updated_at)
    values (${id}, ${staff.username}, ${staff.name}, 'staff', ${departmentIdOf(staff.departmentId)}, ${staff.passwordHash}, ${staff.active},
            ${userIdOf(staff.createdById)}, ${staff.now}, ${staff.now})`);
  return id;
}

/** `endsSessions` raises the version, which also stops a sign-in that is being checked right now. */
export async function updateStaffDetails(
  tx: Transaction,
  userId: string,
  staff: { username: string; name: string; departmentId: string; endsSessions: boolean; now: Date },
): Promise<void> {
  await tx.execute(sql`
    update users set username = ${staff.username}, full_name = ${staff.name}, department_id = ${departmentIdOf(staff.departmentId)},
      version = version + ${staff.endsSessions ? 1 : 0}, updated_at = ${staff.now} where public_id = ${userId}`);
}

export async function updatePassword(tx: Transaction, userId: string, passwordHash: string, now: Date): Promise<void> {
  await tx.execute(sql`update users set password_hash = ${passwordHash}, version = version + 1, updated_at = ${now} where public_id = ${userId}`);
}

export async function updateActive(tx: Transaction, userId: string, active: boolean, now: Date): Promise<void> {
  await tx.execute(sql`update users set is_active = ${active}, version = version + 1, updated_at = ${now} where public_id = ${userId}`);
}

export async function deletePermissions(tx: Transaction, userId: string, options: { keepClosedCategories: boolean }): Promise<void> {
  await tx.execute(sql`
    delete from user_category_permissions p using categories c
    where c.id = p.category_id and p.user_id = ${userIdOf(userId)} and (c.is_active or not ${options.keepClosedCategories}::boolean)`);
}

export async function insertPermissions(tx: Transaction, userId: string, departmentId: string, assignments: readonly StaffCategoryAssignment[]): Promise<void> {
  if (assignments.length === 0) return;
  const rows = assignments.map((item) => sql`(${newPublicId()}, ${userIdOf(userId)}, ${categoryIdOf(item.categoryId)}, ${departmentIdOf(departmentId)}, ${item.canCashIn}, ${item.canExpense})`);
  await tx.execute(sql`
    insert into user_category_permissions (public_id, user_id, category_id, department_id, can_cash_in, can_expense) values ${sql.join(rows, sql`, `)}`);
}
