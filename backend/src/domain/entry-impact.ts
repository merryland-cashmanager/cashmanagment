import { formatBusinessDate } from "@shared/utils/dates";
import type { EntryImpactRow } from "@shared/types/entry-preview";
import type { DayBalance } from "../types/ledger";
import { findShortDay } from "./balance";

/** What an entry does to its own day and to every later day that isn't locked. */
export function buildEntryImpact(days: readonly DayBalance[], businessDate: string, deltaPaise: number): { rows: EntryImpactRow[]; issue: string } {
  const rows = days
    .filter((day) => day.businessDate >= businessDate)
    .map((day) => ({
      day: day.businessDate,
      status: day.status,
      opening: day.openingPaise,
      nextOpening: day.openingPaise + (day.businessDate === businessDate ? 0 : deltaPaise),
      before: day.expectedPaise,
      after: day.expectedPaise + deltaPaise,
    }));
  const short = findShortDay(days, businessDate, deltaPaise);
  return { rows, issue: short ? `There isn't enough cash on ${formatBusinessDate(short.businessDate)}.` : "" };
}
