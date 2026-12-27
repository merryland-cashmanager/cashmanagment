import {
  addDaysToBusinessDate,
  getCurrentBusinessDateIST,
  isValidBusinessDate,
} from "@/lib/dates";
import {
  buildSafeOperationalStatus,
  computeSharedCounterSnapshot,
  computeStaffPersonalSummary,
  getAssignedCategorySummaries,
  selectAuthorizedStaffTodayTransactions,
  toAuthorizedStaffTransaction,
} from "@/lib/ledger";
import {
  authRepository,
  catalogRepository,
  transactionRepository,
  type AuthRepository,
  type CatalogRepository,
  type TransactionRepository,
} from "@/repositories";
import {
  receiptStorageAdapter,
  type ReceiptStorageAdapter,
} from "@/stores/receipt-storage";
import type {
  OperationalStatusSnapshot,
  ServiceResult,
  SharedCounterSnapshot,
  StaffDashboardData,
  StaffSafeTransaction,
  StaffTodayWorkspaceData,
  User,
} from "@/types";

const RECENT_ACTIVITY_LIMIT = 4;

export interface StaffWorkspaceServiceDependencies {
  authRepo: AuthRepository;
  catalogRepo: CatalogRepository;
  txRepo: TransactionRepository;
  receiptStorage?: ReceiptStorageAdapter;
  dateProvider?: () => string;
}

export interface StaffClosingOverviewData {
  businessDate: string;
  departmentName: string | null;
  sharedCounter: SharedCounterSnapshot;
  operationalStatus: OperationalStatusSnapshot;
}

export interface AuthorizedReceiptPayload {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
}

export function createStaffWorkspaceService(
  deps: StaffWorkspaceServiceDependencies
) {
  const getBusinessDate = deps.dateProvider ?? getCurrentBusinessDateIST;
  const receiptStorage = deps.receiptStorage ?? receiptStorageAdapter;

  async function resolveAuthenticatedStaffUser(): Promise<ServiceResult<User>> {
    const session = await deps.authRepo.getSession();
    if (!session) {
      return {
        ok: false,
        error: {
          code: "unauthenticated",
          message: "Sign in to access the Staff workspace.",
        },
      };
    }
    if (!session.user.active || session.user.role !== "staff") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Staff account access is required for this view.",
        },
      };
    }
    return { ok: true, data: session.user };
  }

  function resolveCurrentBusinessDate(overrideDate?: string): string {
    const currentIst = getBusinessDate();
    if (
      overrideDate &&
      isValidBusinessDate(overrideDate) &&
      overrideDate === currentIst
    ) {
      return overrideDate;
    }
    return currentIst;
  }

  return {
    async getStaffDashboardData(
      businessDateOverride?: string
    ): Promise<ServiceResult<StaffDashboardData>> {
      try {
        const authResult = await resolveAuthenticatedStaffUser();
        if (!authResult.ok) return authResult;

        const user = authResult.data;
        const businessDate = resolveCurrentBusinessDate(businessDateOverride);
        const previousDate = addDaysToBusinessDate(businessDate, -1);

        const [
          departments,
          categories,
          permissions,
          todayTransactions,
          openingBalancePaise,
          currentClosing,
          previousDayClosing,
          allClosings,
          correctionRequests,
          correctionOperations,
        ] = await Promise.all([
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listCategoryPermissions(),
          deps.txRepo.listTransactionsByDate(businessDate),
          deps.txRepo.getOpeningBalanceForDate(businessDate),
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.getDailyClosing(previousDate),
          deps.txRepo.listClosings(),
          deps.txRepo.listCorrectionRequests(),
          deps.txRepo.listCorrectionOperations(),
        ]);

        const department =
          departments.find((d) => d.id === user.departmentId) ?? null;
        const assignedCategories = getAssignedCategorySummaries(
          user,
          categories,
          permissions
        );
        const provisionalFlag = allClosings.some(
          (c) => c.businessDate < businessDate && c.status !== "locked"
        );
        const sharedCounter = computeSharedCounterSnapshot({
          businessDate,
          openingBalancePaise,
          transactions: todayTransactions,
          isProvisionalOpening: provisionalFlag,
        });
        const baseStatus = buildSafeOperationalStatus({
          businessDate,
          currentClosing,
          previousDayClosing,
          allClosings,
          expectedBalancePaise: sharedCounter.sharedCashBalancePaise,
        });

        const carryoverPendingReqCount = correctionRequests.filter(
          (r) =>
            r.requestedByUserId === user.id &&
            r.businessDate < businessDate &&
            r.status === "pending"
        ).length;
        const safeAlerts =
          carryoverPendingReqCount > 0
            ? [
                ...baseStatus.safeAlerts,
                {
                  id: `alert_pending_corr_prior_${businessDate}`,
                  severity: "info" as const,
                  title: "Pending correction request awaiting review",
                  message: `${carryoverPendingReqCount} correction ${
                    carryoverPendingReqCount === 1 ? "request" : "requests"
                  } from an earlier day is pending Admin review.`,
                },
              ]
            : baseStatus.safeAlerts;
        const operationalStatus = { ...baseStatus, safeAlerts };

        const authorizedToday = selectAuthorizedStaffTodayTransactions({
          transactions: todayTransactions,
          user,
          businessDate,
          categories,
          departments,
          permissions,
          correctionRequests,
          correctionOperations,
          closingStatus: currentClosing?.status ?? "open",
        });
        const personalSummary = computeStaffPersonalSummary(
          authorizedToday,
          businessDate
        );

        return {
          ok: true,
          data: {
            user: {
              id: user.id,
              username: user.username,
              name: user.name,
              displayLabel: user.displayLabel,
            },
            department,
            assignedCategories,
            sharedCounter,
            personalSummary,
            recentTransactions: authorizedToday.slice(0, RECENT_ACTIVITY_LIMIT),
            operationalStatus,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load Staff dashboard data.",
          },
        };
      }
    },

    async getStaffTodayWorkspace(
      businessDateOverride?: string
    ): Promise<ServiceResult<StaffTodayWorkspaceData>> {
      try {
        const authResult = await resolveAuthenticatedStaffUser();
        if (!authResult.ok) return authResult;

        const user = authResult.data;
        const businessDate = resolveCurrentBusinessDate(businessDateOverride);
        const previousDate = addDaysToBusinessDate(businessDate, -1);

        const [
          departments,
          categories,
          permissions,
          todayTransactions,
          currentClosing,
          previousDayClosing,
          correctionRequests,
          correctionOperations,
        ] = await Promise.all([
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listCategoryPermissions(),
          deps.txRepo.listTransactionsByDate(businessDate),
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.getDailyClosing(previousDate),
          deps.txRepo.listCorrectionRequests(),
          deps.txRepo.listCorrectionOperations(),
        ]);

        const department =
          departments.find((d) => d.id === user.departmentId) ?? null;
        const assignedCategories = getAssignedCategorySummaries(
          user,
          categories,
          permissions
        );
        const authorizedToday = selectAuthorizedStaffTodayTransactions({
          transactions: todayTransactions,
          user,
          businessDate,
          categories,
          departments,
          permissions,
          correctionRequests,
          correctionOperations,
          closingStatus: currentClosing?.status ?? "open",
        });
        const personalSummary = computeStaffPersonalSummary(
          authorizedToday,
          businessDate
        );
        const operationalStatus = buildSafeOperationalStatus({
          businessDate,
          currentClosing,
          previousDayClosing,
        });

        return {
          ok: true,
          data: {
            userId: user.id,
            businessDate,
            department,
            assignedCategories,
            personalSummary,
            transactions: authorizedToday,
            operationalStatus,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load today's transactions.",
          },
        };
      }
    },

    async getAuthorizedTransactionDetail(
      transactionId: string,
      businessDateOverride?: string
    ): Promise<ServiceResult<StaffSafeTransaction>> {
      try {
        const authResult = await resolveAuthenticatedStaffUser();
        if (!authResult.ok) return authResult;

        if (!transactionId.trim()) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Transaction identifier is required.",
            },
          };
        }

        const user = authResult.data;
        const businessDate = resolveCurrentBusinessDate(businessDateOverride);

        const [
          transaction,
          departments,
          categories,
          permissions,
          currentClosing,
          correctionRequests,
          correctionOperations,
        ] = await Promise.all([
          deps.txRepo.getTransactionById(transactionId),
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listCategoryPermissions(),
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.listCorrectionRequests(),
          deps.txRepo.listCorrectionOperations(),
        ]);

        if (!transaction) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Transaction record is unavailable or restricted.",
            },
          };
        }

        const safeTransaction = toAuthorizedStaffTransaction({
          transaction,
          user,
          businessDate,
          categoriesById: new Map(categories.map((c) => [c.id, c])),
          departmentsById: new Map(departments.map((d) => [d.id, d])),
          permissions,
          correctionRequests,
          correctionOperations,
          closingStatus: currentClosing?.status ?? "open",
        });

        if (!safeTransaction) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message: "Transaction record is unavailable or restricted.",
            },
          };
        }

        return { ok: true, data: safeTransaction };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to verify transaction details.",
          },
        };
      }
    },

    async getAuthorizedReceiptBlob(
      transactionId: string,
      businessDateOverride?: string
    ): Promise<ServiceResult<AuthorizedReceiptPayload>> {
      try {
        const authResult = await resolveAuthenticatedStaffUser();
        if (!authResult.ok) return authResult;

        const user = authResult.data;
        const businessDate = resolveCurrentBusinessDate(businessDateOverride);

        const [transaction, departments, categories, permissions] =
          await Promise.all([
            deps.txRepo.getTransactionById(transactionId),
            deps.catalogRepo.listDepartments(),
            deps.catalogRepo.listCategories(),
            deps.catalogRepo.listCategoryPermissions(),
          ]);

        if (!transaction || !transaction.receiptAttachment) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Receipt attachment is unavailable or restricted.",
            },
          };
        }

        const safeTx = toAuthorizedStaffTransaction({
          transaction,
          user,
          businessDate,
          categoriesById: new Map(categories.map((c) => [c.id, c])),
          departmentsById: new Map(departments.map((d) => [d.id, d])),
          permissions,
        });

        if (!safeTx) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message: "Receipt attachment is unavailable or restricted.",
            },
          };
        }

        const blob = await receiptStorage.getReceiptBlob(
          transaction.receiptAttachment.id
        );
        const latest = await resolveAuthenticatedStaffUser();
        if (!latest.ok || latest.data.id !== user.id ||
            latest.data.sessionVersion !== user.sessionVersion ||
            businessDate !== getBusinessDate()) {
          return { ok: false, error: { code: "forbidden", message: "Receipt access changed." } };
        }
        if (!blob) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message:
                "Receipt image was not found in local storage for this device.",
            },
          };
        }

        return {
          ok: true,
          data: {
            attachmentId: transaction.receiptAttachment.id,
            fileName: transaction.receiptAttachment.fileName,
            mimeType: transaction.receiptAttachment.mimeType,
            sizeBytes: transaction.receiptAttachment.sizeBytes,
            blob,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load receipt image.",
          },
        };
      }
    },

    async getStaffClosingOverview(
      businessDateOverride?: string
    ): Promise<ServiceResult<StaffClosingOverviewData>> {
      try {
        const authResult = await resolveAuthenticatedStaffUser();
        if (!authResult.ok) return authResult;

        const user = authResult.data;
        const businessDate = resolveCurrentBusinessDate(businessDateOverride);
        const previousDate = addDaysToBusinessDate(businessDate, -1);

        const [
          department,
          todayTransactions,
          openingBalancePaise,
          currentClosing,
          previousDayClosing,
          allClosings,
        ] = await Promise.all([
          user.departmentId
            ? deps.catalogRepo.getDepartmentById(user.departmentId)
            : Promise.resolve(null),
          deps.txRepo.listTransactionsByDate(businessDate),
          deps.txRepo.getOpeningBalanceForDate(businessDate),
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.getDailyClosing(previousDate),
          deps.txRepo.listClosings(),
        ]);

        const provisionalFlag = allClosings.some(
          (c) => c.businessDate < businessDate && c.status !== "locked"
        );
        const sharedCounter = computeSharedCounterSnapshot({
          businessDate,
          openingBalancePaise,
          transactions: todayTransactions,
          isProvisionalOpening: provisionalFlag,
        });
        const operationalStatus = buildSafeOperationalStatus({
          businessDate,
          currentClosing,
          previousDayClosing,
          allClosings,
          expectedBalancePaise: sharedCounter.sharedCashBalancePaise,
        });

        return {
          ok: true,
          data: {
            businessDate,
            departmentName: department?.name ?? null,
            sharedCounter,
            operationalStatus,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load daily closing status.",
          },
        };
      }
    },
  };
}

export const staffWorkspaceService = createStaffWorkspaceService({
  authRepo: authRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
});
