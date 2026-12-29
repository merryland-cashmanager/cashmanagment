import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { Category, CategoryPermission, Department } from "@shared/types/catalog";
import { newPublicId } from "../core/ids";
import type { Database, Transaction } from "../db/client";
import { departmentIdOf, categoryIdOf } from "./internal-ids";
import { toIso } from "./values";

export async function listDepartments(tx: Database | Transaction): Promise<Department[]> {
  const { rows } = await tx.execute<Department & Record<string, unknown>>(sql`
    select d.public_id as id, d.code, d.name, d.description, d.is_active as active from departments d order by d.id`);
  return rows;
}

type CategoryRow = {
  id: string; department_id: string; name: string; allows_cash_in: boolean; allows_expense: boolean;
  supports_consolidated: boolean; is_provisional: boolean; is_active: boolean; created_at: string; updated_at: string;
};

export function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    departmentId: row.department_id,
    name: row.name,
    allowedTransactionTypes: [...(row.allows_cash_in ? (["cash_in"] as const) : []), ...(row.allows_expense ? (["expense"] as const) : [])],
    supportsConsolidatedCollection: row.supports_consolidated,
    active: row.is_active,
    isProvisional: row.is_provisional,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

async function selectCategories(tx: Database | Transaction, where: SQL): Promise<Category[]> {
  const { rows } = await tx.execute<CategoryRow>(sql`
    select c.public_id as id, d.public_id as department_id, c.name, c.allows_cash_in, c.allows_expense, c.supports_consolidated,
           c.is_provisional, c.is_active, c.created_at, c.updated_at
    from categories c join departments d on d.id = c.department_id where ${where} order by c.id`);
  return rows.map(toCategory);
}

export const listCategories = (tx: Database | Transaction) => selectCategories(tx, sql`true`);

export async function findCategory(tx: Transaction, categoryId: string): Promise<Category | null> {
  return (await selectCategories(tx, sql`c.public_id = ${categoryId}`))[0] ?? null;
}

/** Everyone's category access, or one person's. */
export async function listPermissions(tx: Database | Transaction, userId?: string): Promise<CategoryPermission[]> {
  const { rows } = await tx.execute<CategoryPermission & Record<string, unknown>>(sql`
    select u.public_id as "userId", c.public_id as "categoryId", p.can_cash_in as "canCashIn", p.can_expense as "canExpense"
    from user_category_permissions p join users u on u.id = p.user_id join categories c on c.id = p.category_id
    where ${userId ? sql`u.public_id = ${userId}` : sql`true`} order by p.id`);
  return rows;
}

export interface CategoryValues {
  name: string;
  allowsCashIn: boolean;
  allowsExpense: boolean;
  supportsConsolidated: boolean;
}

export async function insertCategory(
  tx: Transaction,
  category: CategoryValues & { departmentId: string; isProvisional: boolean; isActive: boolean; now: Date },
): Promise<string> {
  const id = newPublicId();
  await tx.execute(sql`
    insert into categories (public_id, department_id, name, allows_cash_in, allows_expense, supports_consolidated, is_provisional, is_active, created_at, updated_at)
    values (${id}, ${departmentIdOf(category.departmentId)}, ${category.name}, ${category.allowsCashIn}, ${category.allowsExpense},
            ${category.supportsConsolidated}, ${category.isProvisional}, ${category.isActive}, ${category.now}, ${category.now})`);
  return id;
}

export async function saveCategory(tx: Transaction, categoryId: string, category: CategoryValues, now: Date): Promise<void> {
  await tx.execute(sql`
    update categories set name = ${category.name}, allows_cash_in = ${category.allowsCashIn}, allows_expense = ${category.allowsExpense},
      supports_consolidated = ${category.supportsConsolidated}, updated_at = ${now} where public_id = ${categoryId}`);
}

export async function saveCategoryActive(tx: Transaction, categoryId: string, isActive: boolean, now: Date): Promise<void> {
  await tx.execute(sql`update categories set is_active = ${isActive}, updated_at = ${now} where public_id = ${categoryId}`);
}

/** Removes access a category no longer offers. A person left with neither use loses the row. */
export async function trimCategoryPermissions(tx: Transaction, categoryId: string, allows: { cashIn: boolean; expense: boolean }): Promise<void> {
  await tx.execute(sql`
    delete from user_category_permissions where category_id = ${categoryIdOf(categoryId)}
      and not ((can_cash_in and ${allows.cashIn}::boolean) or (can_expense and ${allows.expense}::boolean))`);
  await tx.execute(sql`
    update user_category_permissions set can_cash_in = can_cash_in and ${allows.cashIn}::boolean, can_expense = can_expense and ${allows.expense}::boolean
    where category_id = ${categoryIdOf(categoryId)}`);
}
