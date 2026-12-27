import {
  addDaysToBusinessDate,
  formatBusinessDate,
  getCurrentBusinessDateIST,
  isValidBusinessDate,
} from "@/lib/dates";
import {
  buildAdminOperationalStatus,
  buildSafeOperationalStatus,
  computeSharedCounterSnapshot,
  getClosingLifecycleStage,
  listOutstandingClosings,
  toAdminSafeTransaction,
} from "@/lib/ledger";
import { formatINR, parseRupeesToPaise } from "@/lib/money";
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
import {
  ClosingConflictError,
  IdempotencyConflictError,
  StaleClosingSnapshotError,
} from "@/repositories/mock/mock-transaction-repository";
import type {
  AdminClosingRecordView,
  AdminClosingWorkspaceData,
  ClosingFinalizationResult,
  ClosingSubmissionResult,
  DailyClosing,
  RequestClosingRecountInput,
  ServiceResult,
  StaffClosingWorkspaceData,
  SubmitClosingInput,
  User,
  VerifyAndLockClosingInput,
} from "@/types";

export const CLOSING_LIMITS = {
  REMARKS_MAX: 300,
  REASON_MAX: 300,
} as const;

export interface ClosingServiceDependencies {
  authRepo: AuthRepository;
  catalogRepo: CatalogRepository;
  txRepo: TransactionRepository;
  notificationRepo: NotificationRepository;
  dateProvider?: () => string;
}

export function createClosingService(deps: ClosingServiceDependencies) {
  const getBusinessDate = deps.dateProvider ?? getCurrentBusinessDateIST;

  async function resolveActiveUser(): Promise<ServiceResult<User>> {
    const session = await deps.authRepo.getSession();
    if (!session) {
      return {
        ok: false,
        error: {
          code: "unauthenticated",
          message: "Your session expired. Sign in again to access Daily Closing.",
        },
      };
    }
    if (!session.user.active) {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Inactive accounts cannot access Daily Closing.",
        },
      };
    }
    return { ok: true, data: session.user };
  }

  async function resolveAuthorizedStaff(): Promise<ServiceResult<User>> {
    const userRes = await resolveActiveUser();
    if (!userRes.ok) return userRes;
    if (userRes.data.role !== "staff") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Staff account access is required for this closing view.",
        },
      };
    }
    return userRes;
  }

  async function resolveAuthorizedAdmin(): Promise<ServiceResult<User>> {
    const userRes = await resolveActiveUser();
    if (!userRes.ok) return userRes;
    if (userRes.data.role !== "admin") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message:
            "Only Owner / Admin can verify adjustments, request recounts, or lock a closing day.",
        },
      };
    }
    return userRes;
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

  async function buildAdminClosingRecord(params: {
    targetDate: string;
    currentBusinessDate: string;
    allClosings: readonly DailyClosing[];
    knownDates: readonly string[];
  }): Promise<AdminClosingRecordView> {
    const { targetDate, currentBusinessDate, allClosings, knownDates } = params;
    const [
      transactions,
      openingBalancePaise,
      existingClosing,
      users,
      categories,
      departments,
    ] = await Promise.all([
      deps.txRepo.listTransactionsByDate(targetDate),
      deps.txRepo.getOpeningBalanceForDate(targetDate),
      deps.txRepo.getDailyClosing(targetDate),
      deps.catalogRepo.listUsers(),
      deps.catalogRepo.listCategories(),
      deps.catalogRepo.listDepartments(),
    ]);

    const usersById = new Map(users.map((u) => [u.id, u]));
    const categoriesById = new Map(categories.map((c) => [c.id, c]));
    const departmentsById = new Map(departments.map((d) => [d.id, d]));

    const earlierUnresolved = allClosings
      .filter((c) => c.businessDate < targetDate && c.status !== "locked")
      .map((c) => c.businessDate)
      .sort();

    const counterSnapshot = computeSharedCounterSnapshot({
      businessDate: targetDate,
      openingBalancePaise,
      transactions,
      isProvisionalOpening: earlierUnresolved.length > 0,
    });

    const fallbackClosing: DailyClosing = existingClosing ?? {
      id: `cls_${targetDate}`,
      businessDate: targetDate,
      version: 1,
      status: "open",
      openingBalancePaise,
      expectedClosingPaise: counterSnapshot.sharedCashBalancePaise,
      actualCountedPaise: null,
      differencePaise: null,
      adjustmentPaise: null,
      submittedByUserId: null,
      submittedAt: null,
      verifiedByUserId: null,
      verifiedAt: null,
    };

    const closing: DailyClosing = {
      ...fallbackClosing,
      openingBalancePaise,
      expectedClosingPaise:
        fallbackClosing.status === "locked"
          ? fallbackClosing.expectedClosingPaise
          : counterSnapshot.sharedCashBalancePaise,
    };

    const lifecycle = getClosingLifecycleStage(closing);
    const submittedByName = closing.submittedByUserId
      ? closing.submissionRevisions?.at(-1)?.submittedByName ?? usersById.get(closing.submittedByUserId)?.name ?? "Unknown User"
      : null;
    const verifiedByName = closing.verifiedByUserId
      ? usersById.get(closing.verifiedByUserId)?.name ?? "Unknown User"
      : null;

    let linkedAdjustment = null;
    if (closing.adjustmentTransactionId) {
      const adjRaw = transactions.find(
        (t) => t.id === closing.adjustmentTransactionId
      );
      if (adjRaw) {
        linkedAdjustment = toAdminSafeTransaction({
          transaction: adjRaw,
          usersById,
          categoriesById,
          departmentsById,
        });
      }
    }

    const laterDates = knownDates.filter((d) => d > targetDate).sort();
    const nextCarryForwardDate =
      laterDates[0] ?? addDaysToBusinessDate(targetDate, 1);

    return {
      closing,
      lifecycle,
      counterSnapshot,
      submittedByName,
      verifiedByName,
      linkedAdjustment,
      negativeExpectedBalance: counterSnapshot.sharedCashBalancePaise < 0,
      blockingEarlierDates: earlierUnresolved,
      canFinalizeChronologically: earlierUnresolved.length === 0,
      isMissedUnclosedDay:
        targetDate < currentBusinessDate && closing.status === "open",
      nextCarryForwardDate,
      nextCarryForwardPreviewPaise:
        closing.status === "locked"
          ? closing.finalClosingBalancePaise ??
            closing.verifiedCountPaise ??
            counterSnapshot.sharedCashBalancePaise
          : counterSnapshot.sharedCashBalancePaise >= 0
            ? counterSnapshot.sharedCashBalancePaise
            : null,
    };
  }

  return {
    async getStaffClosingWorkspace(
      businessDateOverride?: string
    ): Promise<ServiceResult<StaffClosingWorkspaceData>> {
      try {
        const authResult = await resolveAuthorizedStaff();
        if (!authResult.ok) return authResult;

        const user = authResult.data;
        const businessDate = resolveCurrentBusinessDate(businessDateOverride);
        const previousDate = addDaysToBusinessDate(businessDate, -1);

        const [
          todayTransactions,
          openingBalancePaise,
          currentClosing,
          previousDayClosing,
          allClosings,
          users,
        ] = await Promise.all([
          deps.txRepo.listTransactionsByDate(businessDate),
          deps.txRepo.getOpeningBalanceForDate(businessDate),
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.getDailyClosing(previousDate),
          deps.txRepo.listClosings(),
          deps.catalogRepo.listUsers(),
        ]);

        const earlierPending = listOutstandingClosings(allClosings, businessDate);
        const sharedCounter = computeSharedCounterSnapshot({
          businessDate,
          openingBalancePaise,
          transactions: todayTransactions,
          isProvisionalOpening: earlierPending.length > 0,
        });

        const operationalStatus = buildSafeOperationalStatus({
          businessDate,
          currentClosing,
          previousDayClosing,
          allClosings,
          expectedBalancePaise: sharedCounter.sharedCashBalancePaise,
        });

        const closingLifecycle = getClosingLifecycleStage(currentClosing);
        const usersById = new Map(users.map((u) => [u.id, u]));

        const latestRevision =
          currentClosing?.submissionRevisions &&
          currentClosing.submissionRevisions.length > 0
            ? currentClosing.submissionRevisions[
                currentClosing.submissionRevisions.length - 1
              ]
            : null;

        const currentSubmission =
          currentClosing &&
          currentClosing.status !== "open" &&
          typeof currentClosing.actualCountedPaise === "number"
            ? {
                revisionNumber:
                  latestRevision?.revisionNumber ??
                  currentClosing.currentRevisionNumber ??
                  1,
                submittedByName:
                  latestRevision?.submittedByName ??
                  (currentClosing.submittedByUserId
                    ? usersById.get(currentClosing.submittedByUserId)?.name ??
                      "Staff Member"
                    : "Staff Member"),
                submittedAt:
                  latestRevision?.submittedAt ??
                  currentClosing.submittedAt ??
                  "",
                expectedBalanceSnapshotPaise:
                  latestRevision?.expectedBalanceSnapshotPaise ??
                  currentClosing.expectedClosingPaise,
                actualCountedPaise: currentClosing.actualCountedPaise,
                differencePaise:
                  currentClosing.differencePaise ??
                  currentClosing.actualCountedPaise -
                    currentClosing.expectedClosingPaise,
                remarks: latestRevision?.remarks ?? currentClosing.remarks,
              }
            : null;

        const recountRequest =
          closingLifecycle === "recount_required" &&
          currentClosing?.recountRequest
            ? {
                requestedByName:
                  currentClosing.recountRequest.requestedByName,
                requestedAt: currentClosing.recountRequest.requestedAt,
                reason: currentClosing.recountRequest.reason,
              }
            : null;

        // Note: never expose Admin adjustment reasons or previous-day transactions to Staff
        const finalSummary =
          currentClosing?.status === "locked"
            ? {
                verifiedCountPaise:
                  currentClosing.verifiedCountPaise ??
                  currentClosing.actualCountedPaise ??
                  sharedCounter.sharedCashBalancePaise,
                finalClosingBalancePaise:
                  currentClosing.finalClosingBalancePaise ??
                  currentClosing.verifiedCountPaise ??
                  sharedCounter.sharedCashBalancePaise,
                verifiedAt: currentClosing.verifiedAt,
              }
            : null;

        // Revalidate Staff session before returning
        const confirmed = await resolveAuthorizedStaff();
        if (!confirmed.ok || confirmed.data.id !== user.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading Daily Closing.",
            },
          };
        }

        return {
          ok: true,
          data: {
            user: {
              id: user.id,
              name: user.name,
              displayLabel: user.displayLabel,
            },
            businessDate,
            sharedCounter,
            operationalStatus,
            closingLifecycle,
            closingStatus: currentClosing?.status ?? "open",
            currentSubmission,
            recountRequest,
            finalSummary,
            submissionCount: currentClosing?.submissionRevisions?.length ?? (currentSubmission ? 1 : 0),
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
                : "Unable to load Daily Closing workspace.",
          },
        };
      }
    },

    async getOutstandingClosingDates(): Promise<
      ServiceResult<readonly string[]>
    > {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const currentBusinessDate = getBusinessDate();
        const allClosings = await deps.txRepo.listClosings();
        const outstanding = listOutstandingClosings(
          allClosings,
          currentBusinessDate
        ).map((c) => c.businessDate);

        return { ok: true, data: outstanding };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load outstanding closing dates.",
          },
        };
      }
    },

    async getAuthorizedClosingDetail(
      businessDate: string
    ): Promise<ServiceResult<AdminClosingRecordView>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        if (!isValidBusinessDate(businessDate)) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Invalid business date requested.",
            },
          };
        }

        const currentBusinessDate = getBusinessDate();
        const [allClosings, knownDates] = await Promise.all([
          deps.txRepo.listClosings(),
          deps.txRepo.listKnownBusinessDates(),
        ]);

        const record = await buildAdminClosingRecord({
          targetDate: businessDate,
          currentBusinessDate,
          allClosings,
          knownDates,
        });

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== authResult.data.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while verifying closing record.",
            },
          };
        }

        return { ok: true, data: record };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load closing details.",
          },
        };
      }
    },

    async getAdminClosingWorkspace(
      selectedDateOverride?: string
    ): Promise<ServiceResult<AdminClosingWorkspaceData>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const admin = authResult.data;
        const currentBusinessDate = getBusinessDate();

        // Deduplicated overdue alert check for truly missed ("open") historical closings
        await deps.notificationRepo.ensureOverdueClosingNotifications(
          admin.id,
          currentBusinessDate
        );

        // Ensure today's closing/opening is initialized in adapter before listing
        await deps.txRepo.getOpeningBalanceForDate(currentBusinessDate);

        const [
          allClosings,
          knownDates,
          users,
          todayTransactions,
          todayOpeningPaise,
          todayClosing,
          previousDayClosing,
        ] = await Promise.all([
          deps.txRepo.listClosings(),
          deps.txRepo.listKnownBusinessDates(),
          deps.catalogRepo.listUsers(),
          deps.txRepo.listTransactionsByDate(currentBusinessDate),
          deps.txRepo.getOpeningBalanceForDate(currentBusinessDate),
          deps.txRepo.getDailyClosing(currentBusinessDate),
          deps.txRepo.getDailyClosing(
            addDaysToBusinessDate(currentBusinessDate, -1)
          ),
        ]);

        const outstandingClosings = listOutstandingClosings(
          allClosings,
          currentBusinessDate
        );
        const outstandingDates = outstandingClosings.map((c) => c.businessDate);

        const knownDateSet = new Set(knownDates);
        const selectedBusinessDate =
          selectedDateOverride &&
          isValidBusinessDate(selectedDateOverride) &&
          selectedDateOverride <= currentBusinessDate &&
          (knownDateSet.has(selectedDateOverride) ||
            selectedDateOverride === currentBusinessDate)
            ? selectedDateOverride
            : currentBusinessDate;

        const selectedRecord = await buildAdminClosingRecord({
          targetDate: selectedBusinessDate,
          currentBusinessDate,
          allClosings,
          knownDates,
        });

        const todaySnap = computeSharedCounterSnapshot({
          businessDate: currentBusinessDate,
          openingBalancePaise: todayOpeningPaise,
          transactions: todayTransactions,
          isProvisionalOpening: outstandingDates.length > 0,
        });
        const operationalStatus = buildAdminOperationalStatus({
          businessDate: currentBusinessDate,
          currentClosing: todayClosing,
          previousDayClosing,
          usersById: new Map(users.map((u) => [u.id, u])),
          allClosings,
          expectedBalancePaise: todaySnap.sharedCashBalancePaise,
        });

        // Compute live snapshots for each outstanding date
        const outstandingRecords = await Promise.all(
          outstandingClosings.map(async (c) => {
            const [txs, op] = await Promise.all([
              deps.txRepo.listTransactionsByDate(c.businessDate),
              deps.txRepo.getOpeningBalanceForDate(c.businessDate),
            ]);
            const snap = computeSharedCounterSnapshot({
              businessDate: c.businessDate,
              openingBalancePaise: op,
              transactions: txs,
              isProvisionalOpening: false,
            });
            return {
              businessDate: c.businessDate,
              lifecycle: getClosingLifecycleStage(c),
              expectedClosingPaise: snap.sharedCashBalancePaise,
              actualCountedPaise: c.actualCountedPaise,
              isProvisional: Boolean(
                allClosings.some(
                  (earlier) =>
                    earlier.businessDate < c.businessDate &&
                    earlier.status !== "locked"
                )
              ),
              staleExpectedBalanceFlag: Boolean(c.staleExpectedBalanceFlag),
            };
          })
        );

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading Admin closing workspace.",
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
            currentBusinessDate,
            selectedBusinessDate,
            selectedRecord,
            outstandingDates,
            outstandingRecords,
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
                : "Unable to load Admin closing workspace.",
          },
        };
      }
    },

    async submitDailyClosing(
      input: SubmitClosingInput
    ): Promise<ServiceResult<ClosingSubmissionResult>> {
      try {
        const authResult = await resolveActiveUser();
        if (!authResult.ok) return authResult;
        const actor = authResult.data;

        const currentIstDate = getBusinessDate();
        if (input.openedBusinessDate !== currentIstDate) {
          return {
            ok: false,
            error: {
              code: "date_rollover",
              message: `Business date changed to ${formatBusinessDate(
                currentIstDate
              )} (IST). Refresh and review the updated closing balance before submitting.`,
            },
          };
        }

        // Staff may only submit closing for current IST business date.
        // Admin may initiate closing for current date OR an outstanding historical date <= currentIstDate.
        const targetBusinessDate = input.targetBusinessDate ?? currentIstDate;
        if (actor.role === "staff" && targetBusinessDate !== currentIstDate) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message:
                "Staff can only submit daily closing for the current business date.",
            },
          };
        }
        if (
          !isValidBusinessDate(targetBusinessDate) ||
          targetBusinessDate > currentIstDate
        ) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Invalid closing business date.",
            },
          };
        }

        // Parse non-negative actual counted physical cash (₹0.00 allowed)
        const countResult = parseRupeesToPaise(input.actualCashInput, {
          allowZero: true,
        });
        if (!countResult.ok) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: countResult.error,
            },
          };
        }

        if (input.physicalCountConfirmed !== true) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message:
                "Confirm that you have physically counted the cash in the shared counter.",
            },
          };
        }

        const trimmedRemarks = (input.remarks ?? "").trim();
        if (trimmedRemarks.length > CLOSING_LIMITS.REMARKS_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Remarks must be ${CLOSING_LIMITS.REMARKS_MAX} characters or fewer.`,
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

        const [
          todayTransactions,
          openingBalancePaise,
          existingClosing,
          allClosings,
          recipientAdminUserId,
        ] = await Promise.all([
          deps.txRepo.listTransactionsByDate(targetBusinessDate),
          deps.txRepo.getOpeningBalanceForDate(targetBusinessDate),
          deps.txRepo.getDailyClosing(targetBusinessDate),
          deps.txRepo.listClosings(),
          deps.catalogRepo.getPrimaryAdminRecipientId(),
        ]);

        const earlierPending = listOutstandingClosings(
          allClosings,
          targetBusinessDate
        );
        const snapshot = computeSharedCounterSnapshot({
          businessDate: targetBusinessDate,
          openingBalancePaise,
          transactions: todayTransactions,
          isProvisionalOpening: earlierPending.length > 0,
        });

        if (snapshot.sharedCashBalancePaise !== input.reviewedExpectedPaise) {
          return {
            ok: false,
            error: {
              code: "conflict",
              message: `Expected shared balance updated to ${formatINR(
                snapshot.sharedCashBalancePaise
              )} while preparing closing. Review the updated balance before submitting.`,
            },
          };
        }

        const differencePaise =
          countResult.paise - snapshot.sharedCashBalancePaise;
        if (differencePaise !== 0 && !trimmedRemarks) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message:
                "Explain the cash discrepancy in remarks before submitting.",
            },
          };
        }

        const confirmedBeforeWrite = await resolveActiveUser();
        if (
          !confirmedBeforeWrite.ok ||
          confirmedBeforeWrite.data.id !== actor.id ||
          confirmedBeforeWrite.data.role !== actor.role
        ) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed before submitting daily closing.",
            },
          };
        }

        const uniqueNotifSuffix = Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase();

        let repoRes: {
          closing: DailyClosing;
          notificationCreated: boolean;
          wasIdempotentReplay: boolean;
        };
        try {
          repoRes = await deps.txRepo.submitClosingRecord({
            openedBusinessDate: currentIstDate,
            closingId: existingClosing?.id ?? `cls_${targetBusinessDate}`,
            businessDate: targetBusinessDate,
            actorUserId: actor.id,
            actorName: actor.name,
            actorRole: actor.role,
            recipientAdminUserId,
            actualCountedPaise: countResult.paise,
            expectedBalanceSnapshotPaise: snapshot.sharedCashBalancePaise,
            openingBalancePaise,
            snapshotTotals: {
              openingBalancePaise: snapshot.openingBalancePaise,
              totalCashInPaise: snapshot.totalCashInPaise,
              totalExpensesPaise: snapshot.totalExpensesPaise,
              totalHandoversPaise: snapshot.totalHandoversPaise,
              totalSignedAdjustmentsPaise: snapshot.totalSignedAdjustmentsPaise,
            },
            ...(trimmedRemarks ? { remarks: trimmedRemarks } : {}),
            idempotencyKey,
            notificationId: `ntf_cls_sub_${Date.now()}_${uniqueNotifSuffix}`,
          });
        } catch (err) {
          if (err instanceof IdempotencyConflictError) {
            return {
              ok: false,
              error: { code: "duplicate_submission", message: err.message },
            };
          }
          if (
            err instanceof ClosingConflictError ||
            err instanceof StaleClosingSnapshotError
          ) {
            return {
              ok: false,
              error: { code: "conflict", message: err.message },
            };
          }
          throw err;
        }

        const confirmedAfterWrite = await resolveActiveUser();
        if (
          !confirmedAfterWrite.ok ||
          confirmedAfterWrite.data.id !== actor.id
        ) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session ended while finalizing closing submission.",
            },
          };
        }

        return {
          ok: true,
          data: {
            closing: repoRes.closing,
            lifecycle: getClosingLifecycleStage(repoRes.closing),
            sharedCounter: snapshot,
            notificationCreated: repoRes.notificationCreated,
            wasIdempotentReplay: repoRes.wasIdempotentReplay,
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
                : "Unable to submit daily closing right now.",
          },
        };
      }
    },

    async requestClosingRecount(
      input: RequestClosingRecountInput
    ): Promise<ServiceResult<{ closing: DailyClosing; wasIdempotentReplay: boolean }>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        if (!isValidBusinessDate(input.businessDate)) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Invalid business date for recount request.",
            },
          };
        }

        const trimmedReason = input.reason.trim();
        if (!trimmedReason) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Provide a clear reason for requesting a physical cash recount.",
            },
          };
        }
        if (trimmedReason.length > CLOSING_LIMITS.REASON_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Recount reason must be ${CLOSING_LIMITS.REASON_MAX} characters or fewer.`,
            },
          };
        }

        const idempotencyKey = input.idempotencyKey.trim();
        if (!idempotencyKey) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Missing request key. Please retry.",
            },
          };
        }

        const confirmedBefore = await resolveAuthorizedAdmin();
        if (!confirmedBefore.ok || confirmedBefore.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed before requesting recount.",
            },
          };
        }

        let res: { closing: DailyClosing; wasIdempotentReplay: boolean };
        try {
          res = await deps.txRepo.requestClosingRecountRecord({
            businessDate: input.businessDate,
            adminUserId: admin.id,
            adminName: admin.name,
            reason: trimmedReason,
            expectedRevisionNumber: input.expectedRevisionNumber,
            idempotencyKey,
          });
        } catch (err) {
          if (err instanceof IdempotencyConflictError) {
            return {
              ok: false,
              error: { code: "duplicate_submission", message: err.message },
            };
          }
          if (
            err instanceof ClosingConflictError ||
            err instanceof StaleClosingSnapshotError
          ) {
            return {
              ok: false,
              error: { code: "conflict", message: err.message },
            };
          }
          throw err;
        }

        const confirmedAfter = await resolveAuthorizedAdmin();
        if (!confirmedAfter.ok || confirmedAfter.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session ended while recording recount request.",
            },
          };
        }

        return { ok: true, data: res };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to request physical cash recount.",
          },
        };
      }
    },

    async verifyAndLockClosing(
      input: VerifyAndLockClosingInput
    ): Promise<ServiceResult<ClosingFinalizationResult>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        if (!isValidBusinessDate(input.businessDate)) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Invalid business date for closing verification.",
            },
          };
        }

        if (input.physicalCashVerified !== true) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message:
                "Confirm physical cash verification before locking the business day.",
            },
          };
        }

        const verifiedResult = parseRupeesToPaise(input.verifiedCashInput, {
          allowZero: true,
        });
        if (!verifiedResult.ok) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: verifiedResult.error,
            },
          };
        }

        const trimmedDiffReason = (input.verifiedDiffersReason ?? "").trim();
        if (trimmedDiffReason.length > CLOSING_LIMITS.REASON_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Verification variance note must be ${CLOSING_LIMITS.REASON_MAX} characters or fewer.`,
            },
          };
        }

        const trimmedAdjReason = (input.adjustmentReason ?? "").trim();
        if (trimmedAdjReason.length > CLOSING_LIMITS.REASON_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Adjustment reason must be ${CLOSING_LIMITS.REASON_MAX} characters or fewer.`,
            },
          };
        }

        const idempotencyKey = input.idempotencyKey.trim();
        if (!idempotencyKey) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Missing finalization key. Please retry.",
            },
          };
        }

        const [
          existingClosing,
          dayTransactions,
          openingBalancePaise,
          users,
          categories,
          departments,
          allClosings,
        ] = await Promise.all([
          deps.txRepo.getDailyClosing(input.businessDate),
          deps.txRepo.listTransactionsByDate(input.businessDate),
          deps.txRepo.getOpeningBalanceForDate(input.businessDate),
          deps.catalogRepo.listUsers(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listDepartments(),
          deps.txRepo.listClosings(),
        ]);

        // Pre-validate discrepancy & override reasons (note: replay skips if already locked with same key)
        if (
          existingClosing &&
          existingClosing.status !== "locked" &&
          typeof existingClosing.actualCountedPaise === "number" &&
          verifiedResult.paise !== existingClosing.actualCountedPaise &&
          !trimmedDiffReason
        ) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message:
                "Explain why the Admin-verified physical cash differs from the submitted count.",
            },
          };
        }

        const preSnap = computeSharedCounterSnapshot({
          businessDate: input.businessDate,
          openingBalancePaise,
          transactions: dayTransactions,
          isProvisionalOpening: false,
        });

        if (
          existingClosing &&
          existingClosing.status !== "locked" &&
          verifiedResult.paise !== preSnap.sharedCashBalancePaise &&
          !trimmedAdjReason
        ) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message:
                "A mandatory reason is required to record a closing cash shortage or excess adjustment.",
            },
          };
        }

        const confirmedBefore = await resolveAuthorizedAdmin();
        if (!confirmedBefore.ok || confirmedBefore.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed before locking daily closing.",
            },
          };
        }

        const uniqueAdjSuffix = Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase();

        let repoRes: {
          closing: DailyClosing;
          adjustmentTransaction: import("@/types").CashTransaction | null;
          affectedCarryForwardDates: readonly string[];
          wasIdempotentReplay: boolean;
        };
        try {
          repoRes = await deps.txRepo.verifyAndLockClosingRecord({
            businessDate: input.businessDate,
            adminUserId: admin.id,
            adminName: admin.name,
            verifiedCountPaise: verifiedResult.paise,
            reviewedExpectedPaise: input.reviewedExpectedPaise,
            reviewedRevisionNumber: input.reviewedRevisionNumber,
            ...(trimmedDiffReason
              ? { verifiedDiffersReason: trimmedDiffReason }
              : {}),
            ...(trimmedAdjReason ? { adjustmentReason: trimmedAdjReason } : {}),
            adjustmentTransactionId: `tx_adj_${Date.now()}_${uniqueAdjSuffix}`,
            idempotencyKey,
          });
        } catch (err) {
          if (err instanceof IdempotencyConflictError) {
            return {
              ok: false,
              error: { code: "duplicate_submission", message: err.message },
            };
          }
          if (
            err instanceof ClosingConflictError ||
            err instanceof StaleClosingSnapshotError
          ) {
            return {
              ok: false,
              error: { code: "conflict", message: err.message },
            };
          }
          throw err;
        }

        const updatedTransactions = await deps.txRepo.listTransactionsByDate(
          input.businessDate
        );
        const earlierPending = listOutstandingClosings(
          allClosings.filter((c) => c.businessDate !== input.businessDate),
          input.businessDate
        );
        const sharedCounter = computeSharedCounterSnapshot({
          businessDate: input.businessDate,
          openingBalancePaise,
          transactions: updatedTransactions,
          isProvisionalOpening: earlierPending.length > 0,
        });

        const usersById = new Map(users.map((u) => [u.id, u]));
        const categoriesById = new Map(categories.map((c) => [c.id, c]));
        const departmentsById = new Map(departments.map((d) => [d.id, d]));

        const adjustmentTransaction = repoRes.adjustmentTransaction
          ? toAdminSafeTransaction({
              transaction: repoRes.adjustmentTransaction,
              usersById,
              categoriesById,
              departmentsById,
            })
          : null;

        const confirmedAfter = await resolveAuthorizedAdmin();
        if (!confirmedAfter.ok || confirmedAfter.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session ended while finalizing closing lock.",
            },
          };
        }

        return {
          ok: true,
          data: {
            closing: repoRes.closing,
            sharedCounter,
            adjustmentTransaction,
            affectedCarryForwardDates: repoRes.affectedCarryForwardDates,
            wasIdempotentReplay: repoRes.wasIdempotentReplay,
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
                : "Unable to verify and lock daily closing.",
          },
        };
      }
    },
  };
}

export const closingService = createClosingService({
  authRepo: authRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
  notificationRepo: notificationRepository,
});
