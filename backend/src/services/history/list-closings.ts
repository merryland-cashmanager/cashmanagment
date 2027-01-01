import "server-only";
import type { HistoryClosingsRequest } from "@shared/contracts/history";
import type { AdminClosingHistoryResult } from "@shared/types/history";
import { addDaysToBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { readSnapshot } from "@backend/db/transaction";
import { buildClosingView } from "@backend/domain/closing-view";
import { listRecordedDates } from "@backend/queries/closing";
import { readDays } from "@backend/services/ledger/read-days";
import type { ActionContext } from "@backend/types/context";
import { paginate } from "./resolve-range";

/** Every day with a record, and today, newest first, one page at a time. */
export function listHistoryClosings({ db, clock }: ActionContext, filters: HistoryClosingsRequest): Promise<AdminClosingHistoryResult> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const recorded = await listRecordedDates(tx, today);
    const dates = recorded[0] === today ? recorded : [today, ...recorded];
    const { offset, ...paging } = paginate(dates.length, filters.page, filters.pageSize);
    const shown = dates.slice(offset, offset + paging.pageSize);
    const { facts, openDays } = await readDays(tx, { fromDate: shown[shown.length - 1], toDate: shown[0] }, shown);
    const records = facts.map((day, index) =>
      buildClosingView(day, {
        today,
        blockingEarlierDates: openDays.map((open) => open.businessDate).filter((date) => date < day.businessDate),
        // The list is newest first, so the next day is the one before, which may be on the previous page.
        nextDate: dates[offset + index - 1] ?? addDaysToBusinessDate(day.businessDate, 1),
      }),
    );
    return { currentBusinessDate: today, records, totalMatchedCount: dates.length, ...paging };
  });
}
