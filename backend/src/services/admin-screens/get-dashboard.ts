import "server-only";
import type { AdminDashboardData } from "@shared/types/admin-screens";
import { addDaysToBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { toSession } from "@backend/core/session";
import { readSnapshot } from "@backend/db/transaction";
import { buildAdminOperationalStatus } from "@backend/domain/operational-status";
import { summariseCategories, summariseDepartments, summariseStaff } from "@backend/domain/summaries";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { listCategories, listDepartments } from "@backend/queries/category";
import { countPendingRequests } from "@backend/queries/correction";
import { countUnread } from "@backend/queries/notification";
import { listUsers } from "@backend/queries/staff";
import { listDayTransactions, sumByDay } from "@backend/queries/transaction";
import { readCounterSnapshot } from "@backend/services/ledger/read-counter-snapshot";
import { readDayState } from "@backend/services/ledger/read-day-state";
import type { ActionContext } from "@backend/types/context";

const RECENT_ENTRIES = 6;
const CHART_DAYS = 7;

export function getAdminDashboard({ db, clock, actor }: ActionContext): Promise<AdminDashboardData> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const departments = await listDepartments(tx);
    const rows = await listDayTransactions(tx, today);
    const chartDays = Array.from({ length: CHART_DAYS }, (_, index) => addDaysToBusinessDate(today, index - CHART_DAYS + 1));
    const sums = await sumByDay(tx, chartDays[0], today);
    const { id, name, displayLabel } = toSession(actor).user;
    return {
      adminUser: { id, name, displayLabel },
      businessDate: today,
      sharedCounter: await readCounterSnapshot(tx, today),
      departmentSummaries: summariseDepartments(departments, rows),
      staffSummaries: summariseStaff(await listUsers(tx), departments, rows),
      categorySummaries: summariseCategories(await listCategories(tx), departments, rows),
      weeklyFlow: chartDays.map((businessDate) => ({
        businessDate, cashInPaise: 0, expensePaise: 0, ...sums.get(businessDate), hasRecords: sums.has(businessDate),
      })),
      recentTransactions: rows.slice(0, RECENT_ENTRIES).map(toAdminTransaction),
      allTodayTransactionsCount: rows.length,
      unreadNotificationCount: await countUnread(tx, actor.id),
      operationalStatus: buildAdminOperationalStatus(await readDayState(tx, today), await countPendingRequests(tx)),
    };
  });
}
