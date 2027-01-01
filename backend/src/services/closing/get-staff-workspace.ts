import "server-only";
import type { StaffClosingWorkspaceData } from "@shared/types/closing";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { toSession } from "@backend/core/session";
import { readSnapshot } from "@backend/db/transaction";
import { STALE_REASON } from "@backend/domain/closing-stage";
import { buildOperationalStatus, closingOn } from "@backend/domain/operational-status";
import { countPendingRequests } from "@backend/queries/correction";
import { readCounterSnapshot } from "@backend/services/ledger/read-counter-snapshot";
import { readDayState } from "@backend/services/ledger/read-day-state";
import type { ActionContext } from "@backend/types/context";

/** Today's closing for staff. The owner's private reasons are never included. */
export function getStaffClosingWorkspace({ db, clock, actor }: ActionContext): Promise<StaffClosingWorkspaceData> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const state = await readDayState(tx, today);
    const status = buildOperationalStatus(state);
    const closing = closingOn(state, today);
    const latest = closing?.submissions.at(-1);
    const { id, name, displayLabel } = toSession(actor).user;
    const recount = latest?.recount ?? (latest && { requestedByName: "CashTrack", requestedAt: latest.submittedAt, reason: STALE_REASON });
    return {
      user: { id, name, displayLabel },
      businessDate: today,
      sharedCounter: await readCounterSnapshot(tx, today),
      operationalStatus: status,
      closingLifecycle: status.closingLifecycle,
      closingStatus: status.closingStatus,
      currentSubmission: latest
        ? {
            revisionNumber: latest.revisionNumber, submittedByName: latest.submittedByName, submittedAt: latest.submittedAt,
            expectedBalanceSnapshotPaise: latest.expectedPaise, actualCountedPaise: latest.countedPaise,
            differencePaise: latest.countedPaise - latest.expectedPaise, remarks: latest.remarks ?? undefined,
          }
        : null,
      recountRequest:
        status.closingLifecycle === "recount_required" && recount
          ? { requestedByName: recount.requestedByName, requestedAt: recount.requestedAt, reason: recount.reason }
          : null,
      finalSummary: closing?.locked
        ? { verifiedCountPaise: closing.locked.verifiedCountPaise, finalClosingBalancePaise: closing.locked.verifiedCountPaise, verifiedAt: closing.locked.verifiedAt }
        : null,
      submissionCount: closing?.submissions.length ?? 0,
      pendingCorrectionCount: await countPendingRequests(tx, today),
    };
  });
}
