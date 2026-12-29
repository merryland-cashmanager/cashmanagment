import "server-only";
import type { AdminClosingHistoryResult } from "@shared/types/history";
import { addDaysToBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { readSnapshot } from "@backend/db/transaction";
import { buildClosingView } from "@backend/domain/closing-view";
import { readDays } from "@backend/services/ledger/read-days";
import type { ActionContext } from "@backend/types/context";

const EVER = "0001-01-01";

/** Every day with a record, and today, newest first. */
export function listHistoryClosings({ db, clock }: ActionContext): Promise<AdminClosingHistoryResult> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const { facts, openDays } = await readDays(tx, { fromDate: EVER, toDate: today }, [today]);
    const records = facts.map((day, index) =>
      buildClosingView(day, {
        today,
        blockingEarlierDates: openDays.map((open) => open.businessDate).filter((date) => date < day.businessDate),
        // The list is newest first, so the next day is the one before.
        nextDate: facts[index - 1]?.businessDate ?? addDaysToBusinessDate(day.businessDate, 1),
      }),
    );
    return { currentBusinessDate: today, records };
  });
}
