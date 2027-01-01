import "server-only";
import type { Category } from "@shared/types/catalog";
import type { EntryOptions } from "@shared/types/entry-preview";
import { addDaysToBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { readSnapshot } from "@backend/db/transaction";
import type { Transaction } from "@backend/db/client";
import { listCategories, listDepartments, listPermissions } from "@backend/queries/category";
import { listOpenDays, readCarryForward } from "@backend/queries/closing";
import type { ActionContext, Actor } from "@backend/types/context";
import { readCounterSnapshot } from "./read-counter-snapshot";

/** Staff get their own categories, each with only the kinds of entry they may make in it. */
async function listUsableCategories(tx: Transaction, actor: Actor): Promise<Category[]> {
  const open = (await listCategories(tx)).filter((category) => category.active);
  if (actor.role === "admin") return open;
  const permissions = new Map((await listPermissions(tx, actor.id)).map((item) => [item.categoryId, item]));
  return open
    .filter((category) => category.departmentId === actor.departmentId)
    .map((category) => {
      const own = permissions.get(category.id);
      return { ...category, allowedTransactionTypes: category.allowedTransactionTypes.filter((type) => (type === "cash_in" ? own?.canCashIn : own?.canExpense)) };
    })
    .filter((category) => category.allowedTransactionTypes.length > 0);
}

/** The days, departments and categories this person can choose for an entry. */
export function getEntryOptions({ db, clock, actor }: ActionContext): Promise<EntryOptions> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const submitted = new Set((await listOpenDays(tx)).filter((day) => day.status === "submitted").map((day) => day.businessDate));
    const { firstOpenDate } = await readCarryForward(tx);
    const earliest = actor.role === "admin" ? firstOpenDate : today < firstOpenDate ? firstOpenDate : today;
    const dates: string[] = [];
    for (let date = today; date >= earliest; date = addDaysToBusinessDate(date, -1)) if (!submitted.has(date)) dates.push(date);
    return {
      today,
      todayStatus: today < firstOpenDate ? "locked" : submitted.has(today) ? "submitted" : "open",
      balancePaise: (await readCounterSnapshot(tx, today)).sharedCashBalancePaise,
      dates,
      departments: (await listDepartments(tx)).filter((department) => department.active && (actor.role === "admin" || department.id === actor.departmentId)),
      categories: await listUsableCategories(tx, actor),
    };
  });
}
