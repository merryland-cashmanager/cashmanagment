import {
  addDaysToBusinessDate,
  getCurrentBusinessDateIST,
  resolveIstDateRange,
} from "@/lib/dates";
import {
  computeSharedCounterSnapshot,
  getClosingLifecycleStage,
  toAdminSafeTransaction,
} from "@/lib/ledger";
import {
  authRepository,
  catalogRepository,
  transactionRepository,
  type AuthRepository,
  type CatalogRepository,
  type TransactionRepository,
} from "@/repositories";
import type {
  AdminAuditTrailFilters,
  AdminAuditTrailResult,
  AdminClosingHistoryResult,
  AdminClosingRecordView,
  AdminHistoryEffectiveSummary,
  AdminHistoryTransactionFilters,
  AdminHistoryTransactionsResult,
  AdminSafeTransaction,
  ServiceResult,
  User,
} from "@/types";

export interface HistoryServiceDependencies {
  authRepo: AuthRepository;
  catalogRepo: CatalogRepository;
  txRepo: TransactionRepository;
  dateProvider?: () => string;
}

const DEFAULT_PAGE_SIZE = 15;
const MAX_PAGE_SIZE = 50;

export function createHistoryService(deps: HistoryServiceDependencies) {
  const getBusinessDate = deps.dateProvider ?? getCurrentBusinessDateIST;

  async function resolveAuthorizedAdmin(): Promise<ServiceResult<User>> {
    const session = await deps.authRepo.getSession();
    if (!session) {
      return {
        ok: false,
        error: {
          code: "unauthenticated",
          message: "Sign in as Owner / Admin to access transaction history and audit logs.",
        },
      };
    }
    if (!session.user.active || session.user.role !== "admin") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Owner / Admin access is required for historical records and audit logs.",
        },
      };
    }
    return { ok: true, data: session.user };
  }

  function clampPagination(page?: number, pageSize?: number) {
    const safeSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(5, Math.floor(pageSize ?? DEFAULT_PAGE_SIZE))
    );
    const safePage = Math.max(1, Math.floor(page ?? 1));
    return { safePage, safeSize };
  }

  return {
    async getAdminHistoryTransactions(
      filters: Partial<AdminHistoryTransactionFilters> = {}
    ): Promise<ServiceResult<AdminHistoryTransactionsResult>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const currentBusinessDate = getBusinessDate();
        const preset = filters.datePreset ?? "last_7_days";
        const range = resolveIstDateRange({
          preset,
          currentBusinessDate,
          customFrom: filters.fromDate,
          customTo: filters.toDate,
        });
        if (!range.ok) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: range.message,
            },
          };
        }

        const [
          allTransactions,
          allClosings,
          todayTransactions,
          todayOpeningPaise,
          departments,
          categories,
          users,
          correctionOperations,
          correctionRequests,
        ] = await Promise.all([
          deps.txRepo.listAllTransactions(),
          deps.txRepo.listClosings(),
          deps.txRepo.listTransactionsByDate(currentBusinessDate),
          deps.txRepo.getOpeningBalanceForDate(currentBusinessDate),
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listUsers(),
          deps.txRepo.listCorrectionOperations(),
          deps.txRepo.listCorrectionRequests(),
        ]);

        const provisionalFlag = allClosings.some(
          (c) => c.businessDate < currentBusinessDate && c.status !== "locked"
        );
        const liveSharedCounter = computeSharedCounterSnapshot({
          businessDate: currentBusinessDate,
          openingBalancePaise: todayOpeningPaise,
          transactions: todayTransactions,
          isProvisionalOpening: provisionalFlag,
        });

        const usersById = new Map(users.map((u) => [u.id, u]));
        const categoriesById = new Map(categories.map((c) => [c.id, c]));
        const departmentsById = new Map(departments.map((d) => [d.id, d]));
        const transactionsById = new Map(allTransactions.map((t) => [t.id, t]));
        const correctionOperationsById = new Map(
          correctionOperations.map((o) => [o.id, o])
        );
        const pendingRequestByTxId = new Map(
          correctionRequests
            .filter((r) => r.status === "pending")
            .map((r) => [r.originalTransactionId, r])
        );

        const typeFilter = filters.typeFilter ?? "all";
        const departmentId = filters.departmentId ?? "all";
        const categoryId = filters.categoryId ?? "all";
        const actorUserId = filters.actorUserId ?? "all";
        const correctionStatus = filters.correctionStatus ?? "all";
        const query = (filters.searchQuery ?? "").trim().toLowerCase();

        // Project & sort newest first with deterministic insertion/id tie-breaking
        const projected = allTransactions
          .map((tx, idx) => ({
            idx,
            raw: tx,
            safe: toAdminSafeTransaction({
              transaction: tx,
              usersById,
              categoriesById,
              departmentsById,
              transactionsById,
              correctionOperationsById,
              pendingRequestByTxId,
            }),
          }))
          .filter(({ safe }) => {
            if (
              safe.businessDate < range.fromDate ||
              safe.businessDate > range.toDate
            ) {
              return false;
            }

            if (typeFilter === "correction_related") {
              const isCorr =
                safe.entryRole === "reversal" ||
                safe.entryRole === "replacement" ||
                safe.effectiveStatus === "superseded" ||
                Boolean(safe.pendingCorrectionRequestId);
              if (!isCorr) return false;
            } else if (typeFilter !== "all" && safe.type !== typeFilter) {
              return false;
            }

            if (departmentId !== "all" && safe.departmentId !== departmentId) {
              return false;
            }

            if (categoryId !== "all" && safe.categoryId !== categoryId) {
              return false;
            }

            if (actorUserId !== "all") {
              const matchesActor = safe.actorUserId === actorUserId;
              const matchesAttributedHandover =
                safe.type === "handover" &&
                safe.handoverSourceType === "staff" &&
                safe.handoverSourceUserId === actorUserId;
              if (!matchesActor && !matchesAttributedHandover) {
                return false;
              }
            }

            if (correctionStatus !== "all") {
              if (correctionStatus === "effective" && safe.effectiveStatus !== "effective") {
                return false;
              }
              if (
                correctionStatus === "corrected" &&
                safe.entryRole !== "replacement" &&
                safe.effectiveStatus !== "superseded"
              ) {
                return false;
              }
              if (correctionStatus === "reversed" && safe.effectiveStatus !== "reversed") {
                return false;
              }
              if (correctionStatus === "superseded" && safe.effectiveStatus !== "superseded") {
                return false;
              }
              if (
                correctionStatus === "pending_request" &&
                !safe.pendingCorrectionRequestId
              ) {
                return false;
              }
            }

            if (query) {
              const haystacks = [
                safe.referenceCode,
                safe.actorName,
                safe.departmentName,
                safe.categoryName,
                safe.customerName,
                safe.consolidatedReference,
                safe.purpose,
                safe.recipient,
                safe.sourceReference,
                safe.receivedByName,
                safe.adjustmentReason,
                safe.remarks,
                safe.reversesReferenceCode,
                safe.replacesReferenceCode,
              ];
              const matched = haystacks.some(
                (v) => typeof v === "string" && v.toLowerCase().includes(query)
              );
              if (!matched) return false;
            }

            return true;
          })
          .sort((a, b) => {
            if (a.safe.createdAt !== b.safe.createdAt) {
              return a.safe.createdAt > b.safe.createdAt ? -1 : 1;
            }
            if (a.idx !== b.idx) {
              return b.idx - a.idx;
            }
            return a.safe.id > b.safe.id ? -1 : 1;
          });

        // Compute effective summary totals cleanly without double-counting original + reversal + replacement
        let effectiveCount = 0;
        let effectiveCashInPaise = 0;
        let effectiveExpensePaise = 0;
        let effectiveHandoverPaise = 0;
        let effectiveAdjustmentPaise = 0;
        let correctionLinkedCount = 0;

        for (const { safe } of projected) {
          const isCorrLinked =
            safe.entryRole === "reversal" ||
            safe.entryRole === "replacement" ||
            safe.effectiveStatus === "superseded" ||
            Boolean(safe.pendingCorrectionRequestId);
          if (isCorrLinked) {
            correctionLinkedCount += 1;
          }
          if (safe.effectiveStatus !== "effective") {
            continue;
          }
          effectiveCount += 1;
          if (safe.type === "cash_in") effectiveCashInPaise += safe.amountPaise;
          else if (safe.type === "expense") effectiveExpensePaise += safe.amountPaise;
          else if (safe.type === "handover") effectiveHandoverPaise += safe.amountPaise;
          else if (safe.type === "adjustment") effectiveAdjustmentPaise += safe.amountPaise;
        }

        const effectiveSummary: AdminHistoryEffectiveSummary = {
          effectiveCount,
          rawAuditCount: projected.length,
          effectiveCashInPaise,
          effectiveExpensePaise,
          effectiveHandoverPaise,
          effectiveAdjustmentPaise,
          correctionLinkedCount,
        };

        const { safePage, safeSize } = clampPagination(
          filters.page,
          filters.pageSize
        );
        const totalMatchedCount = projected.length;
        const totalPages = Math.max(1, Math.ceil(totalMatchedCount / safeSize));
        const clampedPage = Math.min(safePage, totalPages);
        const startIdx = (clampedPage - 1) * safeSize;
        const pageItems: AdminSafeTransaction[] = projected
          .slice(startIdx, startIdx + safeSize)
          .map((p) => p.safe);

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading transaction history.",
            },
          };
        }

        return {
          ok: true,
          data: {
            currentBusinessDate,
            liveSharedCounter,
            resolvedFromDate: range.fromDate,
            resolvedToDate: range.toDate,
            departments: departments.filter((d) => d.active),
            categories: categories.filter(
              (c) => c.active || allTransactions.some((t) => t.categoryId === c.id)
            ),
            staffMembers: users
              .filter(
                (u) =>
                  u.role === "staff" &&
                  (u.active || allTransactions.some((t) => t.actorUserId === u.id))
              )
              .map((u) => ({
                id: u.id,
                name: u.name,
                displayLabel: u.active ? u.displayLabel : `${u.name} (Inactive)`,
              })),
            transactions: pageItems,
            totalMatchedCount,
            page: clampedPage,
            pageSize: safeSize,
            totalPages,
            effectiveSummary,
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
                : "Unable to load historical transactions.",
          },
        };
      }
    },

    async getAdminDailyClosingHistory(): Promise<
      ServiceResult<AdminClosingHistoryResult>
    > {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const currentBusinessDate = getBusinessDate();
        await deps.txRepo.getOpeningBalanceForDate(currentBusinessDate);

        const [
          knownDates,
          allClosings,
          allTransactions,
          users,
          categories,
          departments,
        ] = await Promise.all([
          deps.txRepo.listKnownBusinessDates(),
          deps.txRepo.listClosings(),
          deps.txRepo.listAllTransactions(),
          deps.catalogRepo.listUsers(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listDepartments(),
        ]);

        const usersById = new Map(users.map((u) => [u.id, u]));
        const categoriesById = new Map(categories.map((c) => [c.id, c]));
        const departmentsById = new Map(departments.map((d) => [d.id, d]));
        const closingsByDate = new Map(allClosings.map((c) => [c.businessDate, c]));
        const sortedDates = [...knownDates].sort((a, b) => b.localeCompare(a));

        const records: AdminClosingRecordView[] = await Promise.all(
          sortedDates.map(async (targetDate) => {
            const openingBalancePaise =
              await deps.txRepo.getOpeningBalanceForDate(targetDate);
            const dayTransactions = allTransactions.filter(
              (tx) => tx.businessDate === targetDate
            );
            const existingClosing = closingsByDate.get(targetDate) ?? null;
            const earlierUnresolved = allClosings
              .filter(
                (c) => c.businessDate < targetDate && c.status !== "locked"
              )
              .map((c) => c.businessDate)
              .sort();
            const counterSnapshot = computeSharedCounterSnapshot({
              businessDate: targetDate,
              openingBalancePaise,
              transactions: dayTransactions,
              isProvisionalOpening: earlierUnresolved.length > 0,
            });
            const closing = existingClosing ?? {
              id: `cls_${targetDate}`,
              businessDate: targetDate,
              version: 1,
              status: "open" as const,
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

            const lifecycle = getClosingLifecycleStage(closing);
            const submittedByName = closing.submittedByUserId
              ? closing.submissionRevisions?.at(-1)?.submittedByName ?? usersById.get(closing.submittedByUserId)?.name ?? "Unknown User"
              : null;
            const verifiedByName = closing.verifiedByUserId
              ? usersById.get(closing.verifiedByUserId)?.name ?? "Unknown User"
              : null;

            let linkedAdjustment = null;
            if (closing.adjustmentTransactionId) {
              const adjRaw = dayTransactions.find(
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

            const laterKnown = knownDates.filter((d) => d > targetDate).sort();
            const nextCarryForwardDate =
              laterKnown[0] ?? addDaysToBusinessDate(targetDate, 1);

            return {
              closing: {
                ...closing,
                openingBalancePaise,
                expectedClosingPaise:
                  closing.status === "locked"
                    ? closing.expectedClosingPaise
                    : counterSnapshot.sharedCashBalancePaise,
              },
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
          })
        );

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading closing history.",
            },
          };
        }

        return {
          ok: true,
          data: {
            currentBusinessDate,
            records,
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
                : "Unable to load daily closing history.",
          },
        };
      }
    },

    async getAdminAuditTrail(
      filters: Partial<AdminAuditTrailFilters> = {}
    ): Promise<ServiceResult<AdminAuditTrailResult>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const currentBusinessDate = getBusinessDate();
        const preset = filters.datePreset ?? "last_7_days";
        const range = resolveIstDateRange({
          preset,
          currentBusinessDate,
          customFrom: filters.fromDate,
          customTo: filters.toDate,
        });
        if (!range.ok) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: range.message,
            },
          };
        }

        const [events, users] = await Promise.all([
          deps.txRepo.listAuditEvents(),
          deps.catalogRepo.listUsers(),
        ]);

        const actorFilter = filters.actorUserId ?? "all";
        const eventTypeFilter = filters.eventType ?? "all";
        const query = (filters.searchQuery ?? "").trim().toLowerCase();

        const filtered = events
          .filter((evt) => {
            if (
              evt.businessDate < range.fromDate ||
              evt.businessDate > range.toDate
            ) {
              return false;
            }
            if (actorFilter !== "all" && evt.actorUserId !== actorFilter) {
              return false;
            }
            if (
              eventTypeFilter !== "all" &&
              evt.eventType !== eventTypeFilter
            ) {
              return false;
            }
            if (query) {
              const haystacks = [
                evt.entityReferenceCode,
                evt.entityId,
                evt.action,
                evt.summary,
                evt.actorName,
                evt.reason,
                ...(evt.relatedTransactionRefs ?? []),
              ];
              if (
                !haystacks.some(
                  (v) =>
                    typeof v === "string" && v.toLowerCase().includes(query)
                )
              ) {
                return false;
              }
            }
            return true;
          })
          .sort((a, b) =>
            a.occurredAt !== b.occurredAt
              ? a.occurredAt > b.occurredAt
                ? -1
                : 1
              : a.id > b.id
                ? -1
                : 1
          );

        const { safePage, safeSize } = clampPagination(
          filters.page,
          filters.pageSize
        );
        const totalMatchedCount = filtered.length;
        const totalPages = Math.max(1, Math.ceil(totalMatchedCount / safeSize));
        const clampedPage = Math.min(safePage, totalPages);
        const startIdx = (clampedPage - 1) * safeSize;

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading audit trail.",
            },
          };
        }

        return {
          ok: true,
          data: {
            currentBusinessDate,
            resolvedFromDate: range.fromDate,
            resolvedToDate: range.toDate,
            events: filtered.slice(startIdx, startIdx + safeSize),
            totalMatchedCount,
            page: clampedPage,
            pageSize: safeSize,
            totalPages,
            actors: users.map((u) => ({
              id: u.id,
              name: u.name,
              role: u.role,
            })),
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
                : "Unable to load audit trail.",
          },
        };
      }
    },
  };
}

export const historyService = createHistoryService({
  authRepo: authRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
});
