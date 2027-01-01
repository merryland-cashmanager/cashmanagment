import type { ClosingLifecycleStage } from "@shared/types/closing";
import type { MoneyAmount } from "@shared/types/money";
import type { ReportFinancialSummary } from "@shared/types/report";
import type { ReportLedger } from "../../types/report";
import { balanceStart, type DayChain } from "./chain";
import { lifecycleOf } from "./status";

/** The shared counter over the whole period, whatever filters are on. */
export function buildPeriodSummary(
  ledger: ReportLedger,
  chain: DayChain,
  range: { fromDate: string; toDate: string },
  currentBusinessDate: string,
) {
  const { toDate } = range;
  const fromDate = balanceStart(ledger, range);
  const { chainByDate, allLedgerDatesSorted, effectiveAsc, earliestCoveredDate } = chain;
  // 4. Compute Period Global Financial Summary [fromDate .. toDate]
  const periodOpeningAvailable =
    earliestCoveredDate !== null && fromDate >= earliestCoveredDate;
  const fromChain = chainByDate.get(fromDate);
  let periodOpeningBalancePaise: MoneyAmount | null = null;

  if (periodOpeningAvailable) {
    if (fromChain && fromChain.openingAvailable) {
      periodOpeningBalancePaise = fromChain.openingBalancePaise;
    } else {
      // Derive from latest ledger date strictly before fromDate
      const priorCoveredDates = allLedgerDatesSorted.filter(
        (d) => d < fromDate && chainByDate.get(d)?.endingBalancePaise !== null
      );
      const latestPrior = priorCoveredDates[priorCoveredDates.length - 1];
      if (latestPrior) {
        periodOpeningBalancePaise =
          chainByDate.get(latestPrior)?.endingBalancePaise ?? null;
      }
    }
  }

  let globalCashInPaise = 0;
  let globalCashInCount = 0;
  let globalConsolidatedSalesCount = 0;
  let globalExpensePaise = 0;
  let globalExpenseCount = 0;
  let globalHandoverPaise = 0;
  let globalHandoverCount = 0;
  let globalSignedAdjustmentsPaise = 0;
  let globalAdjustmentCount = 0;

  for (const { tx } of effectiveAsc) {
    if (tx.businessDate < fromDate || tx.businessDate > toDate) continue;
    if (tx.type === "cash_in") {
      globalCashInPaise += tx.amountPaise;
      globalCashInCount += 1;
      if (
        tx.collectionMode === "consolidated" &&
        typeof tx.salesCount === "number"
      ) {
        globalConsolidatedSalesCount += tx.salesCount;
      }
    } else if (tx.type === "expense") {
      globalExpensePaise += tx.amountPaise;
      globalExpenseCount += 1;
    } else if (tx.type === "handover") {
      globalHandoverPaise += tx.amountPaise;
      globalHandoverCount += 1;
    } else if (tx.type === "adjustment") {
      globalSignedAdjustmentsPaise += tx.amountPaise;
      globalAdjustmentCount += 1;
    }
  }

  const periodEndingAvailable =
    periodOpeningAvailable && periodOpeningBalancePaise !== null;
  const periodEndingBalancePaise =
    periodEndingAvailable && periodOpeningBalancePaise !== null
      ? periodOpeningBalancePaise +
        globalCashInPaise -
        globalExpensePaise -
        globalHandoverPaise +
        globalSignedAdjustmentsPaise
      : null;

  const toDateClosing = ledger.closingsByDate[toDate] ?? null;
  const toDateClosingLifecycle: ClosingLifecycleStage | "no_record" =
    toDateClosing ? lifecycleOf(toDateClosing) : "no_record";

  // Check if any date <= toDate with recorded activity (within or up to toDate) is unresolved
  const unresolvedInOrBeforeRange = ledger.unlockedBeforeRange || allLedgerDatesSorted.some((d) => {
    if (d > toDate) return false;
    const entry = chainByDate.get(d);
    if (!entry || !entry.hasRecordedActivity) return false;
    return entry.lifecycle !== "locked";
  });

  const isProvisionalChain =
    Boolean(fromChain?.isProvisional) || unresolvedInOrBeforeRange;
  const isEndingVerified =
    periodEndingAvailable &&
    toDateClosingLifecycle === "locked" &&
    !unresolvedInOrBeforeRange;

  const verifiedToDateClosingBalancePaise =
    toDateClosing?.status === "locked"
      ? toDateClosing.finalClosingBalancePaise ??
        toDateClosing.verifiedCountPaise ??
        null
      : null;

  let periodEndingLabel = "Cash at the end";
  if (!periodEndingAvailable) {
    periodEndingLabel = "Cash at the end";
  } else if (isEndingVerified) {
    periodEndingLabel = "Final cash";
  } else if (toDate === currentBusinessDate) {
    periodEndingLabel = "Cash in counter now";
  } else {
    periodEndingLabel = "Expected cash";
  }

  const globalSummary: ReportFinancialSummary = {
    periodOpeningAvailable,
    periodOpeningBalancePaise,
    earliestCoveredDate,
    globalCashInPaise,
    globalCashInCount,
    globalConsolidatedSalesCount,
    globalExpensePaise,
    globalExpenseCount,
    globalHandoverPaise,
    globalHandoverCount,
    globalSignedAdjustmentsPaise,
    globalAdjustmentCount,
    periodEndingAvailable,
    periodEndingBalancePaise,
    periodEndingLabel,
    isEndingVerified,
    // Unclosed activity within the period affects its ending, not its opening.
    isProvisionalOpening: periodOpeningAvailable && ledger.unlockedBeforeRange,
    isProvisionalChain,
    verifiedToDateClosingBalancePaise,
    toDateClosingLifecycle,
  };

  return { globalSummary, periodOpeningAvailable, isProvisionalChain, toDateClosingLifecycle };
}
