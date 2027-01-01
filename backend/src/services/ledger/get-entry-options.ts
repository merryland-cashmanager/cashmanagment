import "server-only";
import type { EntryOptions } from "@shared/types/entry-preview";
import { addDaysToBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { readSnapshot } from "@backend/db/transaction";
import { listCategories, listDepartments } from "@backend/queries/category";
import { listOpenDays, readCarryForward } from "@backend/queries/closing";
import type { ActionContext } from "@backend/types/context";

/** The days, departments and categories the owner can choose for an entry. */
export function getEntryOptions({ db, clock }: ActionContext): Promise<EntryOptions> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const submitted = new Set((await listOpenDays(tx)).filter((day) => day.status === "submitted").map((day) => day.businessDate));
    const { firstOpenDate } = await readCarryForward(tx);
    const dates: string[] = [];
    for (let date = today; date >= firstOpenDate; date = addDaysToBusinessDate(date, -1)) if (!submitted.has(date)) dates.push(date);
    return {
      today,
      dates,
      departments: (await listDepartments(tx)).filter((department) => department.active),
      categories: (await listCategories(tx)).filter((category) => category.active),
    };
  });
}
