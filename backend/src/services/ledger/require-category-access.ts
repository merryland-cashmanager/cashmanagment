import "server-only";
import type { Category, Department } from "@shared/types/catalog";
import { appError } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { findCategory, listDepartments, listPermissions } from "@backend/queries/category";
import type { Actor } from "@backend/types/context";

const refuse = (message: string) => appError("forbidden", message);

/** The owner may use any open category. Staff need their own department and permission for this kind of entry. */
export async function requireCategoryAccess(
  tx: Transaction,
  actor: Pick<Actor, "id" | "role" | "departmentId">,
  departmentId: string | undefined,
  categoryId: string,
  type: "cash_in" | "expense",
): Promise<{ department: Department; category: Category }> {
  const chosen = departmentId ?? actor.departmentId;
  if (actor.role === "staff" && chosen !== actor.departmentId) {
    throw refuse("Your department changed. Reload the page before recording entries.");
  }
  const department = (await listDepartments(tx)).find((item) => item.id === chosen && item.active);
  if (!department) throw refuse("Choose an active department.");
  const category = await findCategory(tx, categoryId);
  if (!category?.active) throw refuse("This category is closed and can't be used for new entries.");
  const label = type === "cash_in" ? "Cash In" : "Expense";
  if (category.departmentId !== department.id || !category.allowedTransactionTypes.includes(type)) {
    throw refuse(`"${category.name}" can't be used for ${label} in ${department.name}.`);
  }
  if (actor.role === "staff") {
    const permission = (await listPermissions(tx, actor.id)).find((item) => item.categoryId === categoryId);
    if (!(type === "cash_in" ? permission?.canCashIn : permission?.canExpense)) {
      throw refuse(`You don't have ${label} access to "${category.name}". Ask the owner.`);
    }
  }
  return { department, category };
}
