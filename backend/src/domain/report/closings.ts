import type { UserRecord } from "@backend/types/catalog";
import type { ClosingLifecycleStage } from "@shared/types/closing";
import type { ReportClosingRow } from "@shared/types/report";
import type { DayChain } from "./chain";
import type { TextTracker } from "./text-tracker";

function getClosingStatusLabel(
  lifecycle: ClosingLifecycleStage | "no_record"
): string {
  switch (lifecycle) {
    case "open":
      return "Open";
    case "submitted":
      return "Submitted (Pending Verification)";
    case "recount_required":
      return "Recount Required";
    case "locked":
      return "Verified & Locked";
    case "no_record":
      return "Missing / No Closing Record";
  }
}

export { getClosingStatusLabel };

export function buildClosingRows(
  chain: DayChain,
  range: { fromDate: string; toDate: string },
  usersById: ReadonlyMap<string, UserRecord>,
  trackText: TextTracker["track"],
) {
  const { fromDate, toDate } = range;
  const { chainByDate, allLedgerDatesSorted } = chain;
  // 7. Build Daily Closing rows for recorded dates inside [fromDate .. toDate]
  const closingDatesInPeriod = allLedgerDatesSorted.filter(
    (d) => d >= fromDate && d <= toDate && chainByDate.get(d)?.hasRecordedActivity
  );

  // Count total calendar days in [fromDate .. toDate] that lack closing records
  const totalDaysInPeriod = (Date.parse(toDate) - Date.parse(fromDate)) / 86_400_000 + 1;

  const closingRows: ReportClosingRow[] = closingDatesInPeriod.map((d) => {
    const entry = chainByDate.get(d)!;
    const c = entry.closing;
    const submittedByName = c?.submittedByUserId
      ? c.submissionRevisions?.at(-1)?.submittedByName ?? usersById.get(c.submittedByUserId)?.name ?? c.submittedByUserId
      : null;
    const verifiedByName =
      c?.status === "locked" && c.verifiedByUserId
        ? usersById.get(c.verifiedByUserId)?.name ?? c.verifiedByUserId
        : null;

    trackText(submittedByName);
    trackText(verifiedByName);
    const expectedBeforeAdjustmentPaise =
      c?.status === "locked"
        ? c.expectedClosingPaise
        : entry.openingAvailable && entry.openingBalancePaise !== null
          ? entry.openingBalancePaise +
            entry.cashInPaise -
            entry.expensePaise -
            entry.handoverPaise +
            entry.existingAdjustmentsBeforeClosingPaise
          : null;

    const submittedCountPaise =
      c && c.status !== "open" && typeof c.actualCountedPaise === "number"
        ? c.actualCountedPaise
        : null;

    const verifiedCountPaise =
      c?.status === "locked"
        ? c.verifiedCountPaise ?? c.finalClosingBalancePaise ?? null
        : null;

    const closingDifferencePaise =
      c?.status === "locked"
        ? c.verifiedDifferencePaise ?? c.differencePaise ?? null
        : c && c.status !== "open" && typeof c.differencePaise === "number"
          ? c.differencePaise
          : null;

    const finalVerifiedBalancePaise =
      c?.status === "locked"
        ? c.finalClosingBalancePaise ?? c.verifiedCountPaise ?? null
        : null;

    return {
      businessDate: d,
      openingBalanceAvailable: entry.openingAvailable,
      openingBalancePaise: entry.openingBalancePaise,
      cashInPaise: entry.cashInPaise,
      expensePaise: entry.expensePaise,
      handoverPaise: entry.handoverPaise,
      existingAdjustmentsBeforeClosingPaise:
        entry.existingAdjustmentsBeforeClosingPaise,
      expectedBeforeAdjustmentPaise,
      submittedCountPaise,
      verifiedCountPaise,
      closingDifferencePaise,
      closingAdjustmentPaise: entry.closingAdjustmentPaise,
      finalVerifiedBalancePaise,
      endingLedgerBalancePaise: entry.endingBalancePaise,
      lifecycle: entry.lifecycle,
      statusLabel: getClosingStatusLabel(entry.lifecycle),
      isProvisional: entry.isProvisional || entry.lifecycle !== "locked",
      submittedByName,
      verifiedByName,
      lockedAt: c?.status === "locked" ? c.verifiedAt : null,
      hasRecordedActivity: entry.hasRecordedActivity,
    };
  });

  const recordedClosingDatesCount = closingRows.filter(
    (r) => r.lifecycle !== "no_record"
  ).length;
  const missingClosingDatesCount = Math.max(
    0,
    totalDaysInPeriod - recordedClosingDatesCount
  );

  return { closingRows, missingClosingDatesCount };
}
