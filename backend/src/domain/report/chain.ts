import type { ClosingLifecycleStage } from "@shared/types/closing";
import type { MoneyAmount } from "@shared/types/money";
import type { DailyChainEntry, ReportEntry, ReportLedger } from "../../types/report";
import { getEffectiveEntryStatus, lifecycleOf } from "./status";

/** The day running balances start from. A period that begins before the books did starts with the opening cash. */
export const balanceStart = (ledger: Pick<ReportLedger, "firstCoveredDate">, { fromDate, toDate }: { fromDate: string; toDate: string }): string =>
  ledger.firstCoveredDate && fromDate < ledger.firstCoveredDate && toDate >= ledger.firstCoveredDate ? ledger.firstCoveredDate : fromDate;

/** Each day's running cash, oldest first. `ledger` holds only the chosen dates. */
export function buildDayChain(ledger: ReportLedger, range: { fromDate: string; toDate: string }) {
  const { toDate } = range;
  const earliestCoveredDate = ledger.firstCoveredDate;
  const openingDatesSorted = Object.keys(ledger.openingBalanceByDate).sort();
  // 2. Partition transactions into effective vs non-effective and index by businessDate
  const effectiveTransactions: Array<{
    tx: ReportEntry;
    index: number;
  }> = [];

  ledger.transactions.forEach((tx, index) => {
    const effectiveStatus = getEffectiveEntryStatus(tx);
    if (effectiveStatus === "effective") {
      effectiveTransactions.push({ tx, index });
    }
  });

  // Sort chronological ascending for running balance calculations
  const effectiveAsc = [...effectiveTransactions].sort((a, b) => {
    if (a.tx.businessDate !== b.tx.businessDate) {
      return a.tx.businessDate.localeCompare(b.tx.businessDate);
    }
    if (a.tx.createdAt !== b.tx.createdAt) {
      return a.tx.createdAt.localeCompare(b.tx.createdAt);
    }
    return a.index - b.index;
  });

  const effectiveByDate = new Map<string, ReportEntry[]>();
  for (const { tx } of effectiveAsc) {
    const arr = effectiveByDate.get(tx.businessDate);
    if (arr) arr.push(tx);
    else effectiveByDate.set(tx.businessDate, [tx]);
  }

  // 3. Build chronological daily global ledger chain starting from earliestCoveredDate
  const allLedgerDatesSet = new Set<string>([
    ...openingDatesSorted,
    ...Object.keys(ledger.closingsByDate),
    ...effectiveByDate.keys(),
  ]);

  // Include the first covered day and toDate if within coverage or if we need closing inspection
  const balanceFrom = balanceStart(ledger, range);
  if (earliestCoveredDate && balanceFrom >= earliestCoveredDate) {
    allLedgerDatesSet.add(balanceFrom);
  }
  if (earliestCoveredDate && toDate >= earliestCoveredDate) {
    allLedgerDatesSet.add(toDate);
  }

  const allLedgerDatesSorted = Array.from(allLedgerDatesSet).sort();

  const chainByDate = new Map<string, DailyChainEntry>();
  const handoverTransferLabels = new Map<string, string>();

  let runningCarryPaise: MoneyAmount | null = ledger.openingAtFromPaise;
  let seenUnresolvedPriorClosing = ledger.unlockedBeforeRange;

  for (const dateStr of allLedgerDatesSorted) {
    const dayTxs = effectiveByDate.get(dateStr) ?? [];
    const closing = ledger.closingsByDate[dateStr] ?? null;
    const lifecycle: ClosingLifecycleStage | "no_record" = closing
      ? lifecycleOf(closing)
      : "no_record";

    let cashInPaise = 0;
    let cashInCount = 0;
    let consolidatedSalesCount = 0;
    let expensePaise = 0;
    let expenseCount = 0;
    let handoverPaise = 0;
    let handoverCount = 0;
    let totalSignedAdjustmentsPaise = 0;
    let adjustmentCount = 0;
    let closingAdjustmentPaise = 0;
    let existingAdjustmentsBeforeClosingPaise = 0;

    for (const tx of dayTxs) {
      if (tx.type === "cash_in") {
        cashInPaise += tx.amountPaise;
        cashInCount += 1;
        if (
          tx.collectionMode === "consolidated" &&
          typeof tx.salesCount === "number"
        ) {
          consolidatedSalesCount += tx.salesCount;
        }
      } else if (tx.type === "expense") {
        expensePaise += tx.amountPaise;
        expenseCount += 1;
      } else if (tx.type === "handover") {
        handoverPaise += tx.amountPaise;
        handoverCount += 1;
      } else if (tx.type === "adjustment") {
        totalSignedAdjustmentsPaise += tx.amountPaise;
        adjustmentCount += 1;
        if (
          closing?.adjustmentTransactionId &&
          tx.id === closing.adjustmentTransactionId
        ) {
          closingAdjustmentPaise += tx.amountPaise;
        } else {
          existingAdjustmentsBeforeClosingPaise += tx.amountPaise;
        }
      }
    }

    const withinCoverage =
      earliestCoveredDate !== null && dateStr >= earliestCoveredDate;
    let openingAvailable = false;
    let openingBalancePaise: MoneyAmount | null = null;

    if (withinCoverage) {
      if (dateStr in ledger.openingBalanceByDate) {
        openingAvailable = true;
        openingBalancePaise = ledger.openingBalanceByDate[dateStr];
      } else if (runningCarryPaise !== null) {
        openingAvailable = true;
        openingBalancePaise = runningCarryPaise;
      }
    }

    const hasRecordedActivity =
      dayTxs.length > 0 ||
      Boolean(closing) ||
      dateStr in ledger.openingBalanceByDate;

    // Classify handover transfers (Full vs Partial) using running balance when opening is known
    if (openingAvailable && openingBalancePaise !== null) {
      let runningIntraDay = openingBalancePaise;
      for (const tx of dayTxs) {
        if (tx.type === "cash_in") runningIntraDay += tx.amountPaise;
        else if (tx.type === "expense") runningIntraDay -= tx.amountPaise;
        else if (tx.type === "adjustment") runningIntraDay += tx.amountPaise;
        else if (tx.type === "handover") {
          runningIntraDay -= tx.amountPaise;
          handoverTransferLabels.set(
            tx.id,
            runningIntraDay === 0 ? "Full Balance Transfer" : "Partial Transfer"
          );
        }
      }
    } else {
      for (const tx of dayTxs) {
        if (tx.type === "handover") {
          handoverTransferLabels.set(tx.id, "Recorded Transfer");
        }
      }
    }

    let endingBalancePaise: MoneyAmount | null = null;
    if (openingAvailable && openingBalancePaise !== null) {
      const computedEnd: MoneyAmount =
        openingBalancePaise +
        cashInPaise -
        expensePaise -
        handoverPaise +
        totalSignedAdjustmentsPaise;

      if (
        closing?.status === "locked" &&
        typeof closing.finalClosingBalancePaise === "number"
      ) {
        endingBalancePaise = closing.finalClosingBalancePaise;
      } else {
        endingBalancePaise = computedEnd;
      }
    } else if (
      closing?.status === "locked" &&
      typeof closing.finalClosingBalancePaise === "number"
    ) {
      endingBalancePaise = closing.finalClosingBalancePaise;
    }

    const isProvisional = seenUnresolvedPriorClosing;

    chainByDate.set(dateStr, {
      businessDate: dateStr,
      openingAvailable,
      openingBalancePaise,
      cashInPaise,
      cashInCount,
      consolidatedSalesCount,
      expensePaise,
      expenseCount,
      handoverPaise,
      handoverCount,
      existingAdjustmentsBeforeClosingPaise,
      closingAdjustmentPaise:
        closing?.status === "locked"
          ? closing.adjustmentPaise ?? closingAdjustmentPaise
          : null,
      totalSignedAdjustmentsPaise,
      adjustmentCount,
      endingBalancePaise,
      isProvisional,
      closing,
      lifecycle,
      hasRecordedActivity,
    });

    if (endingBalancePaise !== null) {
      runningCarryPaise = endingBalancePaise;
    }
    if (hasRecordedActivity && (!closing || closing.status !== "locked")) {
      seenUnresolvedPriorClosing = true;
    }
  }

  return { chainByDate, allLedgerDatesSorted, effectiveAsc, handoverTransferLabels, earliestCoveredDate };
}

export type DayChain = ReturnType<typeof buildDayChain>;
