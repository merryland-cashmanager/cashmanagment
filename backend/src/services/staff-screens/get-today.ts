import "server-only";
import type { StaffTodayWorkspaceData } from "@shared/types/staff-screens";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { readSnapshot } from "@backend/db/transaction";
import { buildOperationalStatus } from "@backend/domain/operational-status";
import { summariseOwnEntries } from "@backend/domain/summaries";
import type { ActionContext } from "@backend/types/context";
import { readOwnDay } from "./read-own-day";

export function getStaffToday({ db, clock, actor }: ActionContext): Promise<StaffTodayWorkspaceData> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const { department, assignedCategories, entries, state } = await readOwnDay(tx, actor, today);
    return {
      userId: actor.id,
      businessDate: today,
      department,
      assignedCategories,
      personalSummary: summariseOwnEntries(entries, today),
      transactions: entries,
      operationalStatus: buildOperationalStatus(state),
    };
  });
}
