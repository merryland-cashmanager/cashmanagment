import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { AssignedCategorySummary, Department } from "@shared/types/catalog";
import type { OperationalStatusSnapshot } from "@shared/types/closing";
import type { MoneyAmount } from "@shared/types/money";
import type { StaffSafeTransaction } from "@shared/types/transaction";

export interface StaffPersonalSummary {
  businessDate: string;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  transactionCount: number;
  cashInCount: number;
  expenseCount: number;
}

export interface StaffDashboardData {
  user: {
    id: string;
    username: string;
    name: string;
    displayLabel: string;
  };
  department: Department | null;
  assignedCategories: readonly AssignedCategorySummary[];
  sharedCounter: SharedCounterSnapshot;
  personalSummary: StaffPersonalSummary;
  recentTransactions: readonly StaffSafeTransaction[];
  operationalStatus: OperationalStatusSnapshot;
}

export interface StaffTodayWorkspaceData {
  userId: string;
  businessDate: string;
  department: Department | null;
  assignedCategories: readonly AssignedCategorySummary[];
  personalSummary: StaffPersonalSummary;
  transactions: readonly StaffSafeTransaction[];
  operationalStatus: OperationalStatusSnapshot;
}
