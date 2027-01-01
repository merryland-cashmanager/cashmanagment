import type { DepartmentCode } from "@shared/types/auth";
import type { DailyCashFlow, SharedCounterSnapshot } from "@shared/types/balance";
import type { Category, Department } from "@shared/types/catalog";
import type { AdminOperationalStatusSnapshot } from "@shared/types/closing";
import type { MoneyAmount } from "@shared/types/money";
import type { AdminSafeTransaction, HandoverSourceOption } from "@shared/types/transaction";

export interface AdminDepartmentSummary {
  departmentId: string;
  departmentCode: DepartmentCode;
  departmentName: string;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  netActivityPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
}

export interface AdminStaffSummary {
  userId: string;
  name: string;
  displayLabel: string;
  avatarInitials: string;
  departmentId: string | null;
  departmentName: string;
  active: boolean;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  lastTransactionAt: string | null;
}

export interface AdminCategorySummary {
  categoryId: string;
  categoryName: string;
  departmentId: string;
  departmentName: string;
  isProvisional: boolean;
  supportsCashIn: boolean;
  supportsExpense: boolean;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  consolidatedSalesCount: number;
}

export interface AdminDashboardData {
  adminUser: {
    id: string;
    name: string;
    displayLabel: string;
  };
  businessDate: string;
  sharedCounter: SharedCounterSnapshot;
  departmentSummaries: readonly AdminDepartmentSummary[];
  staffSummaries: readonly AdminStaffSummary[];
  categorySummaries: readonly AdminCategorySummary[];
  weeklyFlow: readonly DailyCashFlow[];
  recentTransactions: readonly AdminSafeTransaction[];
  allTodayTransactionsCount: number;
  unreadNotificationCount: number;
  operationalStatus: AdminOperationalStatusSnapshot;
}

export interface AdminTodayActivityData {
  businessDate: string;
  sharedCounter: SharedCounterSnapshot;
  departments: readonly Department[];
  staffMembers: readonly { id: string; name: string; displayLabel: string }[];
  categories: readonly Category[];
  transactions: readonly AdminSafeTransaction[];
  operationalStatus: AdminOperationalStatusSnapshot;
}

export interface AdminHandoverWorkspaceData {
  adminUser: {
    id: string;
    name: string;
    displayLabel: string;
  };
  businessDate: string;
  sharedCounter: SharedCounterSnapshot;
  operationalStatus: AdminOperationalStatusSnapshot;
  sourceOptions: readonly HandoverSourceOption[];
  todayHandovers: readonly AdminSafeTransaction[];
  todayHandoverCount: number;
  todayHandoverTotalPaise: MoneyAmount;
}
