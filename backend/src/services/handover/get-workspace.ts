import "server-only";
import type { AdminHandoverWorkspaceData } from "@shared/types/admin-screens";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { toSession } from "@backend/core/session";
import { readSnapshot } from "@backend/db/transaction";
import { buildHandoverSources } from "@shared/utils/handover-sources";
import { buildAdminOperationalStatus } from "@backend/domain/operational-status";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { listDepartments } from "@backend/queries/category";
import { countPendingRequests } from "@backend/queries/correction";
import { listUsers } from "@backend/queries/staff";
import { listDayTransactions } from "@backend/queries/transaction";
import { readCounterSnapshot } from "@backend/services/ledger/read-counter-snapshot";
import { readDayState } from "@backend/services/ledger/read-day-state";
import type { ActionContext } from "@backend/types/context";

export function getHandoverWorkspace({ db, clock, actor }: ActionContext): Promise<AdminHandoverWorkspaceData> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const sharedCounter = await readCounterSnapshot(tx, today);
    const handovers = (await listDayTransactions(tx, today)).filter((row) => row.type === "handover").map(toAdminTransaction);
    const { id, name, displayLabel } = toSession(actor).user;
    return {
      adminUser: { id, name, displayLabel },
      businessDate: today,
      sharedCounter,
      operationalStatus: buildAdminOperationalStatus(await readDayState(tx, today), await countPendingRequests(tx)),
      sourceOptions: buildHandoverSources(await listUsers(tx), await listDepartments(tx)),
      todayHandovers: handovers,
      todayHandoverCount: handovers.length,
      todayHandoverTotalPaise: sharedCounter.totalHandoversPaise,
    };
  });
}
