import type { UserRecord } from "@backend/types/catalog";
import type { Category, Department } from "@shared/types/catalog";
import type { ClosingLifecycleStage, DailyClosing } from "@shared/types/closing";
import type { CorrectionOperation, CorrectionRequest } from "@shared/types/correction";
import type { MoneyAmount } from "@shared/types/money";
import type { ReportConfiguration } from "@shared/types/report";
import type { CashTransaction } from "@shared/types/transaction";

export type ReportEntry = CashTransaction;

/** Everything a report reads: the chosen dates, plus what is needed to start the running cash. */
export interface ReportLedger {
  snapshotRevisionId: string;
  /** The first day the clinic has books for. */
  firstCoveredDate: string | null;
  /** Cash at the start of the first chosen day; null before the books begin. */
  openingAtFromPaise: MoneyAmount | null;
  /** True when an earlier day is still waiting to be locked. */
  unlockedBeforeRange: boolean;
  openingBalanceByDate: Readonly<Record<string, MoneyAmount>>;
  closingsByDate: Readonly<Record<string, DailyClosing>>;
  transactions: readonly ReportEntry[];
  correctionRequests: readonly CorrectionRequest[];
  correctionOperations: readonly CorrectionOperation[];
}

export interface DailyChainEntry {
  businessDate: string;
  openingAvailable: boolean;
  openingBalancePaise: MoneyAmount | null;
  cashInPaise: MoneyAmount;
  cashInCount: number;
  consolidatedSalesCount: number;
  expensePaise: MoneyAmount;
  expenseCount: number;
  handoverPaise: MoneyAmount;
  handoverCount: number;
  existingAdjustmentsBeforeClosingPaise: MoneyAmount;
  closingAdjustmentPaise: MoneyAmount | null;
  totalSignedAdjustmentsPaise: MoneyAmount;
  adjustmentCount: number;
  endingBalancePaise: MoneyAmount | null;
  isProvisional: boolean;
  closing: DailyClosing | null;
  lifecycle: ClosingLifecycleStage | "no_record";
  hasRecordedActivity: boolean;
}

export interface BuildReportParams {
  ledger: ReportLedger;
  configuration: ReportConfiguration;
  currentBusinessDate: string;
  generatedByAdmin: { id: string; name: string };
  departments: readonly Department[];
  categories: readonly Category[];
  users: readonly UserRecord[];
  generatedAt: string;
}
