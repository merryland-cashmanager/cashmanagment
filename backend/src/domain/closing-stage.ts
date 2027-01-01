import type { ClosingLifecycleStage } from "@shared/types/closing";
import type { ClosingRecord } from "../types/closing";
import type { DayBalance } from "../types/ledger";

export const STALE_REASON = "The expected cash changed after this count. Count the cash again before it can be locked.";

/** A count goes stale when an earlier day's change moved what should be in the drawer. If it moves back, the count is good again. */
export function isCountStale(closing: ClosingRecord | null, day: DayBalance | undefined): boolean {
  const latest = closing?.submissions.at(-1);
  return Boolean(closing?.status === "submitted" && latest && day && latest.expectedPaise !== day.expectedPaise);
}

export function getLifecycle(closing: ClosingRecord | null, day: DayBalance | undefined): ClosingLifecycleStage {
  if (closing?.status === "locked") return "locked";
  // A day with a count is only ever open again because the owner asked for a recount.
  if (closing?.submissions.at(-1)?.recount || isCountStale(closing, day)) return "recount_required";
  return closing?.status === "submitted" ? "submitted" : "open";
}
