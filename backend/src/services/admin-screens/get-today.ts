import "server-only";
import type { AdminTodayActivityData } from "@shared/types/admin-screens";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { readSnapshot } from "@backend/db/transaction";
import { summariseStaff } from "@backend/domain/summaries";
import { buildAdminOperationalStatus } from "@backend/domain/operational-status";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { listCategories, listDepartments } from "@backend/queries/category";
import { countPendingRequests } from "@backend/queries/correction";
import { listUsers } from "@backend/queries/staff";
import { listDayTransactions } from "@backend/queries/transaction";
import { readCounterSnapshot } from "@backend/services/ledger/read-counter-snapshot";
import { readDayState } from "@backend/services/ledger/read-day-state";
import type { ActionContext } from "@backend/types/context";

export function getAdminToday({ db, clock }: ActionContext): Promise<AdminTodayActivityData> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const departments = await listDepartments(tx);
    return {
      businessDate: today,
      sharedCounter: await readCounterSnapshot(tx, today),
      departments: departments.filter((department) => department.active),
      staffMembers: summariseStaff(await listUsers(tx), departments, []).map(({ userId, name, displayLabel }) => ({ id: userId, name, displayLabel })),
      categories: (await listCategories(tx)).filter((category) => category.active),
      transactions: (await listDayTransactions(tx, today)).map(toAdminTransaction),
      operationalStatus: buildAdminOperationalStatus(await readDayState(tx, today), await countPendingRequests(tx)),
    };
  });
}
