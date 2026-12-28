import {
  addDaysToBusinessDate,
  getCurrentBusinessDateIST,
  isValidBusinessDate,
} from "@/lib/dates";
import {
  buildAdminOperationalStatus,
  computeAdminCategorySummaries,
  computeAdminDepartmentSummaries,
  computeAdminStaffSummaries,
  computeDailyCashFlow,
  computeSharedCounterSnapshot,
  selectAdminTodayTransactions,
  toAdminSafeTransaction,
} from "@/lib/ledger";
import {
  authRepository,
  catalogRepository,
  notificationRepository,
  transactionRepository,
  type AuthRepository,
  type CatalogRepository,
  type NotificationRepository,
  type TransactionRepository,
} from "@/repositories";
import type { AuthorizedReceiptPayload } from "@/services/staff-workspace-service";
import {
  receiptStorageAdapter,
  type ReceiptStorageAdapter,
} from "@/stores/receipt-storage";
import type {
  AdminDashboardData,
  AdminSafeTransaction,
  AdminTodayActivityData,
  ServiceResult,
  User,
} from "@/types";

const DASHBOARD_RECENT_ACTIVITY_LIMIT = 6;

export interface AdminDashboardServiceDependencies {
  authRepo: AuthRepository;
  catalogRepo: CatalogRepository;
  txRepo: TransactionRepository;
  notificationRepo: NotificationRepository;
  receiptStorage?: ReceiptStorageAdapter;
  dateProvider?: () => string;
}

export function createAdminDashboardService(
  deps: AdminDashboardServiceDependencies
) {
  const getBusinessDate = deps.dateProvider ?? getCurrentBusinessDateIST;
  const receiptStorage = deps.receiptStorage ?? receiptStorageAdapter;

  async function resolveAuthorizedAdmin(): Promise<ServiceResult<User>> {
    const session = await deps.authRepo.getSession();
    if (!session) {
      return {
        ok: false,
        error: {
          code: "unauthenticated",
          message: "Sign in as Owner / Admin to access the Admin workspace.",
        },
      };
    }
    if (!session.user.active || session.user.role !== "admin") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Owner / Admin access is required for this view.",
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
    async getAdminDashboardData(
      businessDateOverride?: string
    ): Promise<ServiceResult<AdminDashboardData>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const admin = authResult.data;
        const businessDate = resolveCurrentBusinessDate(businessDateOverride);
        const previousDate = addDaysToBusinessDate(businessDate, -1);

        await deps.notificationRepo.ensureOverdueClosingNotifications(
          admin.id,
          businessDate
        );

        const [
          departments,
          categories,
          users,
          todayTransactions,
          openingBalancePaise,
          currentClosing,
          previousDayClosing,
          allClosings,
          notifications,
          correctionRequests,
          correctionOperations,
          allTransactions,
        ] = await Promise.all([
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listUsers(),
          deps.txRepo.listTransactionsByDate(businessDate),
          deps.txRepo.getOpeningBalanceForDate(businessDate),
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.getDailyClosing(previousDate),
          deps.txRepo.listClosings(),
          deps.notificationRepo.listNotificationsForRecipient(admin.id),
          deps.txRepo.listCorrectionRequests(),
          deps.txRepo.listCorrectionOperations(),
          deps.txRepo.listAllTransactions(),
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

        const baseOpStatus = buildAdminOperationalStatus({
          businessDate,
          currentClosing,
          previousDayClosing,
          usersById: new Map(users.map((u) => [u.id, u])),
          allClosings,
          expectedBalancePaise: sharedCounter.sharedCashBalancePaise,
        });
        const pendingCorrectionCount = correctionRequests.filter(
          (r) => r.status === "pending"
        ).length;
        const operationalStatus = {
          ...baseOpStatus,
          pendingCorrectionCount,
        };

        const departmentSummaries = computeAdminDepartmentSummaries({
          departments,
          transactions: todayTransactions,
          businessDate,
        });

        const staffSummaries = computeAdminStaffSummaries({
          users,
          departments,
          transactions: todayTransactions,
          businessDate,
        });

        const categorySummaries = computeAdminCategorySummaries({
          categories,
          departments,
          transactions: todayTransactions,
          businessDate,
        });

        const allToday = selectAdminTodayTransactions({
          transactions: todayTransactions,
          businessDate,
          users,
          categories,
          departments,
          correctionOperations,
          correctionRequests,
        });

        const unreadNotificationCount = notifications.filter(
          (n) => n.readAt === null
        ).length;

        // Revalidate session before returning
        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading Admin dashboard.",
            },
          };
        }

        return {
          ok: true,
          data: {
            adminUser: {
              id: admin.id,
              name: admin.name,
              displayLabel: admin.displayLabel,
            },
            businessDate,
            sharedCounter,
            departmentSummaries,
            staffSummaries,
            categorySummaries,
            weeklyFlow: computeDailyCashFlow({
              transactions: allTransactions,
              businessDates: [-6, -5, -4, -3, -2, -1, 0].map((delta) =>
                addDaysToBusinessDate(businessDate, delta)
              ),
            }),
            recentTransactions: allToday.slice(0, DASHBOARD_RECENT_ACTIVITY_LIMIT),
            allTodayTransactionsCount: allToday.length,
            unreadNotificationCount,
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
                : "Unable to load Admin dashboard data.",
          },
        };
      }
    },

    async getAdminTodayTransactions(
      businessDateOverride?: string
    ): Promise<ServiceResult<AdminTodayActivityData>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const admin = authResult.data;
        const businessDate = resolveCurrentBusinessDate(businessDateOverride);
        const previousDate = addDaysToBusinessDate(businessDate, -1);

        const [
          departments,
          categories,
          users,
          todayTransactions,
          openingBalancePaise,
          currentClosing,
          previousDayClosing,
          correctionRequests,
          correctionOperations,
        ] = await Promise.all([
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listUsers(),
          deps.txRepo.listTransactionsByDate(businessDate),
          deps.txRepo.getOpeningBalanceForDate(businessDate),
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.getDailyClosing(previousDate),
          deps.txRepo.listCorrectionRequests(),
          deps.txRepo.listCorrectionOperations(),
        ]);

        const operationalStatus = buildAdminOperationalStatus({
          businessDate,
          currentClosing,
          previousDayClosing,
          usersById: new Map(users.map((u) => [u.id, u])),
        });

        const sharedCounter = computeSharedCounterSnapshot({
          businessDate,
          openingBalancePaise,
          transactions: todayTransactions,
          isProvisionalOpening: operationalStatus.isProvisionalOpening,
        });

        const transactions = selectAdminTodayTransactions({
          transactions: todayTransactions,
          businessDate,
          users,
          categories,
          departments,
          correctionOperations,
          correctionRequests,
        });

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading today's activity.",
            },
          };
        }

        return {
          ok: true,
          data: {
            businessDate,
            sharedCounter,
            departments: departments.filter((d) => d.active),
            staffMembers: users
              .filter((u) => u.role === "staff")
              .map((u) => ({
                id: u.id,
                name: u.name,
                displayLabel: u.displayLabel,
              })),
            categories: categories.filter((c) => c.active),
            transactions,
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
                : "Unable to load current-day Admin activity.",
          },
        };
      }
    },

    async getAuthorizedAdminTransactionDetail(
      transactionId: string
    ): Promise<ServiceResult<AdminSafeTransaction>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const admin = authResult.data;

        const [
          transaction,
          allTransactions,
          users,
          categories,
          departments,
          correctionOperations,
          correctionRequests,
        ] = await Promise.all([
          deps.txRepo.getTransactionById(transactionId),
          deps.txRepo.listAllTransactions(),
          deps.catalogRepo.listUsers(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listDepartments(),
          deps.txRepo.listCorrectionOperations(),
          deps.txRepo.listCorrectionRequests(),
        ]);

        if (!transaction) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Transaction record not found.",
            },
          };
        }

        const safeTx = toAdminSafeTransaction({
          transaction,
          usersById: new Map(users.map((u) => [u.id, u])),
          categoriesById: new Map(categories.map((c) => [c.id, c])),
          departmentsById: new Map(departments.map((d) => [d.id, d])),
          transactionsById: new Map(allTransactions.map((t) => [t.id, t])),
          correctionOperationsById: new Map(
            correctionOperations.map((o) => [o.id, o])
          ),
          pendingRequestByTxId: new Map(
            correctionRequests
              .filter((r) => r.status === "pending")
              .map((r) => [r.originalTransactionId, r])
          ),
        });

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while verifying transaction details.",
            },
          };
        }

        return { ok: true, data: safeTx };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load transaction details.",
          },
        };
      }
    },

    async getAuthorizedAdminReceiptBlob(
      transactionId: string,
      attachmentId?: string
    ): Promise<ServiceResult<AuthorizedReceiptPayload>> {
      try {
        const detailResult =
          await this.getAuthorizedAdminTransactionDetail(transactionId);
        if (!detailResult.ok) return detailResult;

        const safeTx = detailResult.data;
        if (!safeTx.receiptAttachment) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "No receipt attachment is linked to this transaction.",
            },
          };
        }
        if (attachmentId && safeTx.receiptAttachment.id !== attachmentId) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Requested receipt attachment does not match record.",
            },
          };
        }

        const blob = await receiptStorage.getReceiptBlob(
          safeTx.receiptAttachment.id
        );
        if (!blob) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message:
                "Receipt image was not found in local storage for this browser.",
            },
          };
        }

        // Revalidate Admin session after async IndexedDB read
        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading receipt image.",
            },
          };
        }

        return {
          ok: true,
          data: {
            attachmentId: safeTx.receiptAttachment.id,
            fileName: safeTx.receiptAttachment.fileName,
            mimeType: safeTx.receiptAttachment.mimeType,
            sizeBytes: safeTx.receiptAttachment.sizeBytes,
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
  };
}

export const adminDashboardService = createAdminDashboardService({
  authRepo: authRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
  notificationRepo: notificationRepository,
});
