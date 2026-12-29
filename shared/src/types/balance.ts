import type { MoneyAmount } from "@shared/types/money";

export interface SharedCounterSnapshot {
  businessDate: string;
  openingBalancePaise: MoneyAmount;
  totalCashInPaise: MoneyAmount;
  totalExpensesPaise: MoneyAmount;
  totalHandoversPaise: MoneyAmount;
  totalSignedAdjustmentsPaise: MoneyAmount;
  sharedCashBalancePaise: MoneyAmount;
  lastUpdatedAt: string | null;
  isProvisionalOpening: boolean;
}

export interface DailyCashFlow {
  businessDate: string;
  cashInPaise: number;
  expensePaise: number;
  /** False when the ledger holds nothing for the day, which is not the same as zero. */
  hasRecords: boolean;
}
