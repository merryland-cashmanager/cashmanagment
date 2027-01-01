import type { AdminOperationalStatusSnapshot, OperationalStatusSnapshot } from "@shared/types/closing";
import { addDaysToBusinessDate } from "@shared/utils/dates";
import type { ClosingRecord } from "../types/closing";
import type { DayBalance } from "../types/ledger";
import { getLifecycle, isCountStale, STALE_REASON } from "./closing-stage";

/** Everything the screens need to know about which days are open, counted or locked. */
export interface DayState {
  today: string;
  /** Every day that isn't locked, oldest first, with today added if nothing has happened yet. */
  days: readonly DayBalance[];
  /** Records of the days that aren't locked, plus today's and yesterday's. */
  closings: readonly ClosingRecord[];
}

export const closingOn = (state: DayState, businessDate: string) => state.closings.find((closing) => closing.businessDate === businessDate) ?? null;
export const earlierOpenDays = (state: DayState, businessDate: string) => state.days.filter((day) => day.businessDate < businessDate);

/** Safe for staff: nothing here names another person or shows earlier days' entries. */
export function buildOperationalStatus(state: DayState): OperationalStatusSnapshot {
  const { today } = state;
  const closing = closingOn(state, today);
  const day = state.days.find((item) => item.businessDate === today);
  const stage = getLifecycle(closing, day);
  const isStale = isCountStale(closing, day);
  const recountReason = closing?.submissions.at(-1)?.recount?.reason ?? null;
  const [oldest] = earlierOpenDays(state, today);
  return {
    businessDate: today,
    closingStatus: closing?.status ?? "open",
    closingLifecycle: stage,
    recountReason,
    isSubmittedStale: isStale,
    staleReason: isStale ? STALE_REASON : null,
    negativeExpectedBalance: false,
    previousDayBusinessDate: addDaysToBusinessDate(today, -1),
    previousDayUnresolved: Boolean(oldest),
    isProvisionalOpening: Boolean(oldest),
  };
}

export function buildAdminOperationalStatus(state: DayState, pendingCorrectionCount: number): AdminOperationalStatusSnapshot {
  const base = buildOperationalStatus(state);
  const closing = closingOn(state, state.today);
  const latest = closing?.submissions.at(-1);
  const yesterday = base.previousDayBusinessDate;
  const previous = closingOn(state, yesterday);
  const outstanding = earlierOpenDays(state, state.today).map((day) => day.businessDate);
  return {
    ...base,
    previousDayExpectedPaise: previous?.locked?.expectedPaise ?? state.days.find((day) => day.businessDate === yesterday)?.expectedPaise ?? null,
    previousDayCountedPaise: previous?.submissions.at(-1)?.countedPaise ?? null,
    todaySubmittedByName: latest?.submittedByName ?? null,
    todaySubmittedAt: latest?.submittedAt ?? null,
    todayVerifiedByName: closing?.locked?.verifiedByName ?? null,
    todayVerifiedAt: closing?.locked?.verifiedAt ?? null,
    outstandingClosingCount: outstanding.length,
    outstandingClosingDates: outstanding,
    pendingCorrectionCount,
  };
}
