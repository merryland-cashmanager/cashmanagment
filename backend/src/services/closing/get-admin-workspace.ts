import "server-only";
import type { AdminClosingWorkspaceData } from "@shared/types/closing";
import { addDaysToBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { toSession } from "@backend/core/session";
import { readSnapshot } from "@backend/db/transaction";
import { getLifecycle, isCountStale } from "@backend/domain/closing-stage";
import { buildClosingView } from "@backend/domain/closing-view";
import { buildAdminOperationalStatus, closingOn, earlierOpenDays } from "@backend/domain/operational-status";
import { findNextDay, readCarryForward } from "@backend/queries/closing";
import { findClosingByDate } from "@backend/queries/closing-record";
import { countPendingRequests } from "@backend/queries/correction";
import { readClosingFacts } from "@backend/services/ledger/read-closing-facts";
import { readDayState } from "@backend/services/ledger/read-day-state";
import type { ActionContext } from "@backend/types/context";

/** One day's closing plus every earlier day still waiting. An unusable date falls back to today. */
export function getAdminClosingWorkspace({ db, clock, actor }: ActionContext, requestedDate: string | undefined): Promise<AdminClosingWorkspaceData> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const { firstOpenDate } = await readCarryForward(tx);
    const canShow = requestedDate && requestedDate <= today && (requestedDate >= firstOpenDate || (await findClosingByDate(tx, requestedDate)));
    const selected = canShow ? requestedDate : today;
    const state = await readDayState(tx, today);
    const outstanding = earlierOpenDays(state, today);
    const { id, name, displayLabel } = toSession(actor).user;
    return {
      adminUser: { id, name, displayLabel },
      currentBusinessDate: today,
      selectedBusinessDate: selected,
      selectedRecord: buildClosingView(await readClosingFacts(tx, selected), {
        today,
        blockingEarlierDates: earlierOpenDays(state, selected).map((day) => day.businessDate),
        nextDate: (await findNextDay(tx, selected)) ?? addDaysToBusinessDate(selected, 1),
      }),
      pendingCorrectionCount: await countPendingRequests(tx, selected),
      outstandingDates: outstanding.map((day) => day.businessDate),
      outstandingRecords: outstanding.map((day, index) => {
        const closing = closingOn(state, day.businessDate);
        return {
          businessDate: day.businessDate,
          lifecycle: getLifecycle(closing, day),
          expectedClosingPaise: day.expectedPaise,
          actualCountedPaise: closing?.submissions.at(-1)?.countedPaise ?? null,
          isProvisional: index > 0,
          staleExpectedBalanceFlag: isCountStale(closing, day),
        };
      }),
      operationalStatus: buildAdminOperationalStatus(state, await countPendingRequests(tx)),
    };
  });
}
