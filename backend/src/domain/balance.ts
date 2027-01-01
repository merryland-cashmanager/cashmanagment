import { formatBusinessDate } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import { appError } from "../core/errors";
import type { CarryForward, DayBalance } from "../types/ledger";

const DAY_CLOSED = {
  submitted: "The cash for this day has been counted and is waiting for the owner. No entries can be added now.",
  missing: "This business day is already locked or was never open. Choose an open day.",
};

/**
 * The open days, plus the chosen day if nothing has happened on it yet. A quiet day starts with what the day before
 * ended with.
 */
export function withDay(days: readonly DayBalance[], carry: CarryForward, businessDate: string): DayBalance[] {
  if (businessDate < carry.firstOpenDate) throw appError("closed_day", DAY_CLOSED.missing);
  if (days.some((day) => day.businessDate === businessDate)) return [...days];
  const earlier = days.filter((day) => day.businessDate < businessDate);
  const openingPaise = earlier.at(-1)?.expectedPaise ?? carry.paise;
  const added: DayBalance = { businessDate, status: "open", openingPaise, cashInPaise: 0, expensePaise: 0, handoverPaise: 0, expectedPaise: openingPaise };
  return [...earlier, added, ...days.slice(earlier.length)];
}

export function requireOpenDay(days: readonly DayBalance[], businessDate: string): DayBalance {
  const day = days.find((item) => item.businessDate === businessDate);
  if (!day) throw appError("closed_day", DAY_CLOSED.missing);
  if (day.status === "submitted") throw appError("closed_day", DAY_CLOSED.submitted);
  return day;
}

/** The first day from `fromDate` on that this change would leave with less than zero cash. */
export const findShortDay = (days: readonly DayBalance[], fromDate: string, deltaPaise: number): DayBalance | undefined =>
  days.find((day) => day.businessDate >= fromDate && day.expectedPaise + deltaPaise < 0);

/** Taking cash out changes every later day too, so each of them must still have enough. */
export function requireEnoughCash(days: readonly DayBalance[], fromDate: string, deltaPaise: number): void {
  const short = findShortDay(days, fromDate, deltaPaise);
  if (!short) return;
  throw appError(
    "insufficient_balance",
    short.businessDate === fromDate
      ? `There is only ${formatINR(short.expectedPaise)} at the counter.`
      : `This would leave too little cash on ${formatBusinessDate(short.businessDate)}.`,
  );
}
