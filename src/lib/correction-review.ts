import { computeSharedCounterSnapshot, computeTransactionFingerprint } from "@/lib/ledger";
import type { CashTransaction, DailyClosing, TransactionCorrectionFields } from "@/types";

// Bind the reviewed draft to the same ledger, day and closing versions at commit.
// This is an optimistic concurrency check, never a source of authorization.
export function correctionRevision(
  transactions: readonly CashTransaction[], closings: readonly DailyClosing[],
  today: string, id: string, kind: string, fields: TransactionCorrectionFields
) {
  const days = closings.map(c => [
    c.businessDate,c.openingBalancePaise,c.version,c.status,c.currentRevisionNumber,
    c.recountRequested,c.staleExpectedBalanceFlag,c.finalClosingBalancePaise,
  ]).sort(([a],[b])=>String(a).localeCompare(String(b)));
  return JSON.stringify([today,id,kind,fields,days,transactions.map(t=>t.id===id ? computeTransactionFingerprint(t) : [t.id,t.amountPaise,t.businessDate,t.supersededByCorrectionId])]);
}

export function downstreamBlock(
  transactions: readonly CashTransaction[], closings: readonly DailyClosing[],
  source: string, delta: number
) {
  if (!delta) return;
  for (const day of closings) {
    if (day.businessDate <= source) continue;
    if (day.status === "locked") return "Locked opening on " + day.businessDate;
    const openingBalancePaise = day.openingBalancePaise + delta;
    const result = computeSharedCounterSnapshot({
      transactions, openingBalancePaise, businessDate:day.businessDate, isProvisionalOpening:true,
    });
    if (openingBalancePaise < 0 || result.sharedCashBalancePaise < 0)
      return "Insufficient cash on " + day.businessDate;
  }
}
