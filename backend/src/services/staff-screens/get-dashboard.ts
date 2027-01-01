import "server-only";
import type { OperationalAlert } from "@shared/types/closing";
import type { StaffDashboardData } from "@shared/types/staff-screens";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { toSession } from "@backend/core/session";
import { readSnapshot } from "@backend/db/transaction";
import { buildOperationalStatus } from "@backend/domain/operational-status";
import { summariseOwnEntries } from "@backend/domain/summaries";
import { countOwnWaitingRequests } from "@backend/queries/correction";
import { readCounterSnapshot } from "@backend/services/ledger/read-counter-snapshot";
import type { ActionContext } from "@backend/types/context";
import { readOwnDay } from "./read-own-day";

const RECENT_ENTRIES = 4;

const waitingAlert = (count: number, today: string): OperationalAlert => ({
  id: `alert_pending_corr_prior_${today}`,
  severity: "info",
  title: "Pending correction request awaiting review",
  message: `${count} correction ${count === 1 ? "request" : "requests"} from an earlier day is pending Admin review.`,
});

export function getStaffDashboard({ db, clock, actor }: ActionContext): Promise<StaffDashboardData> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const { department, assignedCategories, entries, state } = await readOwnDay(tx, actor, today);
    const status = buildOperationalStatus(state);
    const waiting = await countOwnWaitingRequests(tx, actor.id, today);
    const { id, username, name, displayLabel } = toSession(actor).user;
    return {
      user: { id, username, name, displayLabel },
      department,
      assignedCategories,
      sharedCounter: await readCounterSnapshot(tx, today),
      personalSummary: summariseOwnEntries(entries, today),
      recentTransactions: entries.slice(0, RECENT_ENTRIES),
      operationalStatus: waiting > 0 ? { ...status, safeAlerts: [...status.safeAlerts, waitingAlert(waiting, today)] } : status,
    };
  });
}
