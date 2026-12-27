import {
  addDaysToBusinessDate,
  formatBusinessDate,
  getCurrentBusinessDateIST,
  isValidBusinessDate,
} from "@/lib/dates";
import {
  buildAdminOperationalStatus,
  computeSharedCounterSnapshot,
  selectAdminTodayTransactions,
  toAdminSafeTransaction,
} from "@/lib/ledger";
import { formatINR, parseRupeesToPaise } from "@/lib/money";
import {
  authRepository,
  catalogRepository,
  transactionRepository,
  type AuthRepository,
  type CatalogRepository,
  type TransactionRepository,
} from "@/repositories";
import {
  ClosedDayMutationError,
  IdempotencyConflictError,
  InsufficientCashBalanceError,
} from "@/repositories/mock/mock-transaction-repository";
import type {
  AdminHandoverWorkspaceData,
  AdminSafeTransaction,
  CreateHandoverInput,
  CreateHandoverRecordPayload,
  Department,
  HandoverCommitResult,
  HandoverSourceOption,
  ServiceResult,
  User,
} from "@/types";

export const HANDOVER_LIMITS = {
  REMARKS_MAX: 300,
} as const;

export const SHARED_COUNTER_SOURCE_KEY = "shared_counter";

export interface HandoverServiceDependencies {
  authRepo: AuthRepository;
  catalogRepo: CatalogRepository;
  txRepo: TransactionRepository;
  dateProvider?: () => string;
}

export function buildHandoverSourceOptions(
  users: readonly User[],
  departments: readonly Department[]
): HandoverSourceOption[] {
  const departmentsById = new Map(departments.map((d) => [d.id, d]));

  const staffOptions: HandoverSourceOption[] = users
    .filter((user) => user.role === "staff" && user.active)
    .map((user) => {
      const deptName = user.departmentId
        ? departmentsById.get(user.departmentId)?.name ?? "Counter Staff"
        : "Counter Staff";
      return {
        key: `staff:${user.id}`,
        sourceType: "staff",
        staffUserId: user.id,
        label: `${user.name} (${deptName})`,
        description: `Cash handed over physically by ${user.name}`,
      };
    });

  return [
    ...staffOptions,
    {
      key: SHARED_COUNTER_SOURCE_KEY,
      sourceType: "shared_counter",
      label: "Shared Counter / All Staff",
      description: "Combined physical cash from the shared counter",
    },
  ];
}

export function createHandoverService(deps: HandoverServiceDependencies) {
  const getBusinessDate = deps.dateProvider ?? getCurrentBusinessDateIST;

  async function resolveAuthorizedAdmin(): Promise<ServiceResult<User>> {
    const session = await deps.authRepo.getSession();
    if (!session) {
      return {
        ok: false,
        error: {
          code: "unauthenticated",
          message:
            "Your session expired. Sign in as Owner / Admin to manage handovers.",
        },
      };
    }
    if (!session.user.active || session.user.role !== "admin") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Only the Owner / Admin account can manage cash handovers.",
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
    async getHandoverWorkspaceData(
      businessDateOverride?: string
    ): Promise<ServiceResult<AdminHandoverWorkspaceData>> {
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
        ] = await Promise.all([
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listUsers(),
          deps.txRepo.listTransactionsByDate(businessDate),
          deps.txRepo.getOpeningBalanceForDate(businessDate),
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.getDailyClosing(previousDate),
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

        const allToday = selectAdminTodayTransactions({
          transactions: todayTransactions,
          businessDate,
          users,
          categories,
          departments,
        });
        const todayHandovers = allToday.filter((tx) => tx.type === "handover");
        const sourceOptions = buildHandoverSourceOptions(users, departments);

        // Revalidate Admin session after async reads
        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading handover workspace.",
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
            operationalStatus,
            sourceOptions,
            todayHandovers,
            todayHandoverCount: todayHandovers.length,
            todayHandoverTotalPaise: sharedCounter.totalHandoversPaise,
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
                : "Unable to load cash handover workspace.",
          },
        };
      }
    },

    async getTodayHandovers(
      businessDateOverride?: string
    ): Promise<ServiceResult<readonly AdminSafeTransaction[]>> {
      const result = await this.getHandoverWorkspaceData(businessDateOverride);
      if (!result.ok) return result;
      return { ok: true, data: result.data.todayHandovers };
    },

    async getAuthorizedHandoverDetail(
      transactionId: string,
      businessDateOverride?: string
    ): Promise<ServiceResult<AdminSafeTransaction>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const admin = authResult.data;
        const businessDate = resolveCurrentBusinessDate(businessDateOverride);

        const [transaction, users, categories, departments] =
          await Promise.all([
            deps.txRepo.getTransactionById(transactionId),
            deps.catalogRepo.listUsers(),
            deps.catalogRepo.listCategories(),
            deps.catalogRepo.listDepartments(),
          ]);

        if (!transaction || transaction.type !== "handover") {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Handover record not found.",
            },
          };
        }

        if (transaction.businessDate !== businessDate) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message:
                "Historical handover inspection is deferred to Phase 09.",
            },
          };
        }

        const safeTx = toAdminSafeTransaction({
          transaction,
          usersById: new Map(users.map((u) => [u.id, u])),
          categoriesById: new Map(categories.map((c) => [c.id, c])),
          departmentsById: new Map(departments.map((d) => [d.id, d])),
        });

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while verifying handover record.",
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
                : "Unable to load handover details.",
          },
        };
      }
    },

    async createHandover(
      input: CreateHandoverInput
    ): Promise<ServiceResult<HandoverCommitResult>> {
      try {
        // 1. Resolve authenticated Owner / Admin strictly from session
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        // 2. Enforce current Asia/Kolkata business date & rollover check
        const businessDate = getBusinessDate();
        if (input.openedBusinessDate !== businessDate || (input.businessDate !== undefined && input.businessDate !== businessDate)) {
          return {
            ok: false,
            error: {
              code: "date_rollover",
              message: `Business date changed to ${formatBusinessDate(
                businessDate
              )} (IST). Review the updated date and balance before confirming handover.`,
            },
          };
        }

        const previousDate = addDaysToBusinessDate(businessDate, -1);

        // 3. Load closing state, catalog, and ledger snapshot
        const [
          currentClosing,
          previousClosing,
          departments,
          categories,
          users,
          todayTransactions,
          openingBalancePaise,
        ] = await Promise.all([
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.getDailyClosing(previousDate),
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listUsers(),
          deps.txRepo.listTransactionsByDate(businessDate),
          deps.txRepo.getOpeningBalanceForDate(businessDate),
        ]);

        // 4. Reject submitted or locked closing days
        if (currentClosing?.status === "locked") {
          return {
            ok: false,
            error: {
              code: "closed_day",
              message:
                "Daily closing is locked for today. New cash handovers are not permitted.",
            },
          };
        }
        if (currentClosing?.status === "submitted") {
          return {
            ok: false,
            error: {
              code: "closed_day",
              message:
                "Daily closing has been submitted for Admin verification. New handovers are paused unless returned to open.",
            },
          };
        }

        // 5. Exact integer paise amount validation
        const amountResult = parseRupeesToPaise(input.amountInput);
        if (!amountResult.ok) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: amountResult.error,
            },
          };
        }

        // 6. Validate dynamic handover source attribution
        const sourceOptions = buildHandoverSourceOptions(users, departments);
        const selectedSource = sourceOptions.find(
          (option) => option.key === input.sourceKey.trim()
        );
        if (!selectedSource) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Select who physically handed over this cash.",
            },
          };
        }

        // 7. Enforce explicit physical receipt confirmation
        if (input.physicalReceiptConfirmed !== true) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message:
                "Confirm physical receipt and counting of the cash before saving.",
            },
          };
        }

        // 8. Validate optional remarks & idempotency key
        const trimmedRemarks = (input.remarks ?? "").trim();
        if (trimmedRemarks.length > HANDOVER_LIMITS.REMARKS_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Remarks must be ${HANDOVER_LIMITS.REMARKS_MAX} characters or fewer.`,
            },
          };
        }

        const idempotencyKey = input.idempotencyKey.trim();
        if (!idempotencyKey) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Missing submission key. Please retry.",
            },
          };
        }

        const isProvisionalOpening = Boolean(
          previousClosing && previousClosing.status !== "locked"
        );
        const usersById = new Map(users.map((u) => [u.id, u]));
        const categoriesById = new Map(categories.map((c) => [c.id, c]));
        const departmentsById = new Map(departments.map((d) => [d.id, d]));

        // 9. Pre-check idempotency BEFORE checking live available balance (so retries after zero balance stay idempotent)
        const idempotencyCheck = await deps.txRepo.checkHandoverIdempotency(
          idempotencyKey,
          {
            actorUserId: admin.id,
            receivedByUserId: admin.id,
            businessDate,
            amountPaise: amountResult.paise,
            handoverSourceType: selectedSource.sourceType,
            handoverSourceUserId: selectedSource.staffUserId,
            sourceReference: selectedSource.label,
            remarks: trimmedRemarks || undefined,
          }
        );

        if (idempotencyCheck.status === "conflict") {
          return {
            ok: false,
            error: {
              code: "duplicate_submission",
              message:
                "This submission key was already used for a different handover.",
            },
          };
        }

        if (idempotencyCheck.status === "replay") {
          const confirmed = await resolveAuthorizedAdmin();
          if (!confirmed.ok || confirmed.data.id !== admin.id) {
            return {
              ok: false,
              error: {
                code: "unauthenticated",
                message: "Session changed during handover confirmation.",
              },
            };
          }

          const latestTransactions =
            await deps.txRepo.listTransactionsByDate(businessDate);
          const sharedCounter = computeSharedCounterSnapshot({
            businessDate,
            openingBalancePaise,
            transactions: latestTransactions,
            isProvisionalOpening,
          });
          return {
            ok: true,
            data: {
              transaction: toAdminSafeTransaction({
                transaction: idempotencyCheck.transaction,
                usersById,
                categoriesById,
                departmentsById,
              }),
              sharedCounter,
              wasIdempotentReplay: true,
            },
          };
        }

        // 10. Validate available shared balance before mutation lock
        const snapshotBefore = computeSharedCounterSnapshot({
          businessDate,
          openingBalancePaise,
          transactions: todayTransactions,
          isProvisionalOpening,
        });

        if (amountResult.paise > snapshotBefore.sharedCashBalancePaise) {
          return {
            ok: false,
            error: {
              code: "insufficient_balance",
              message: `Handover exceeds available shared cash (${formatINR(
                snapshotBefore.sharedCashBalancePaise
              )}).`,
            },
          };
        }

        // 11. Revalidate Admin session immediately prior to atomic write
        const confirmedBeforeWrite = await resolveAuthorizedAdmin();
        if (!confirmedBeforeWrite.ok || confirmedBeforeWrite.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message:
                "Your session changed before confirming the handover. Please sign in again.",
            },
          };
        }

        const uniqueSuffix = Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase();
        const payload: CreateHandoverRecordPayload = {
          reviewedBalancePaise: input.reviewedBalancePaise,
          transactionId: `tx_ho_${Date.now()}_${uniqueSuffix}`,
          actorUserId: admin.id,
          receivedByUserId: admin.id,
          businessDate,
          amountPaise: amountResult.paise,
          handoverSourceType: selectedSource.sourceType,
          ...(selectedSource.staffUserId
            ? { handoverSourceUserId: selectedSource.staffUserId }
            : {}),
          sourceReference: selectedSource.label,
          physicalReceiptConfirmed: true,
          physicalReceiptConfirmedAt: new Date().toISOString(),
          ...(trimmedRemarks ? { remarks: trimmedRemarks } : {}),
          idempotencyKey,
        };

        let repoResult: {
          transaction: import("@/types").CashTransaction;
          wasIdempotentReplay: boolean;
        };
        try {
          repoResult = await deps.txRepo.createHandoverTransaction(payload);
        } catch (err) {
          if (err instanceof ClosedDayMutationError) {
            return {
              ok: false,
              error: { code: "closed_day", message: err.message },
            };
          }
          if (err instanceof IdempotencyConflictError) {
            return {
              ok: false,
              error: { code: "duplicate_submission", message: err.message },
            };
          }
          if (err instanceof InsufficientCashBalanceError) {
            return {
              ok: false,
              error: { code: "insufficient_balance", message: err.message },
            };
          }
          throw err;
        }

        const updatedTransactions =
          await deps.txRepo.listTransactionsByDate(businessDate);
        const sharedCounter = computeSharedCounterSnapshot({
          businessDate,
          openingBalancePaise,
          transactions: updatedTransactions,
          isProvisionalOpening,
        });

        const confirmedAfterWrite = await resolveAuthorizedAdmin();
        if (!confirmedAfterWrite.ok || confirmedAfterWrite.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session ended while finalizing handover.",
            },
          };
        }

        return {
          ok: true,
          data: {
            transaction: toAdminSafeTransaction({
              transaction: repoResult.transaction,
              usersById,
              categoriesById,
              departmentsById,
            }),
            sharedCounter,
            wasIdempotentReplay: repoResult.wasIdempotentReplay,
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
                : "Unable to persist handover. Please try again.",
          },
        };
      }
    },
  };
}

export const handoverService = createHandoverService({
  authRepo: authRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
});
