import "server-only";
import type { AssignedCategorySummary, Department } from "@shared/types/catalog";
import type { StaffSafeTransaction } from "@shared/types/transaction";
import type { Transaction } from "@backend/db/client";
import { assignedCategoriesOf } from "@backend/domain/directory";
import { buildOperationalStatus, type DayState } from "@backend/domain/operational-status";
import { toOwnEntry } from "@backend/domain/transaction-view";
import { listCategories, listDepartments, listPermissions } from "@backend/queries/category";
import { listOwnEntries } from "@backend/queries/transaction";
import { readDayState } from "@backend/services/ledger/read-day-state";
import type { Actor } from "@backend/types/context";

/** What both staff screens start from: their access, their entries today and the state of the day. */
export async function readOwnDay(tx: Transaction, actor: Actor, today: string): Promise<{
  department: Department | null;
  assignedCategories: AssignedCategorySummary[];
  entries: StaffSafeTransaction[];
  state: DayState;
}> {
  const state = await readDayState(tx, today);
  const canRequestCorrection = buildOperationalStatus(state).closingStatus === "open";
  const categories = await listCategories(tx);
  return {
    department: (await listDepartments(tx)).find((department) => department.id === actor.departmentId) ?? null,
    assignedCategories: assignedCategoriesOf(actor.id, categories, await listPermissions(tx, actor.id)).filter((category) => category.active),
    entries: (await listOwnEntries(tx, actor.id, today)).map((row) => toOwnEntry(row, { canRequestCorrection })),
    state,
  };
}
