import { resolveEntryDate } from "@/lib/entry-impact";
import { getCurrentBusinessDateIST } from "@/lib/dates";
import {
  computeSharedCounterSnapshot,
  projectOwnEntry,
} from "@/lib/ledger";
import { parseRupeesToPaise } from "@/lib/money";
import {
  authRepository,
  catalogRepository,
  transactionRepository,
  type AuthRepository,
  type CatalogRepository,
  type TransactionRepository,
} from "@/repositories";
import {
  CatalogAuthorizationError,
  ClosedDayMutationError,
  DuplicateConsolidatedReferenceError,
  IdempotencyConflictError,
} from "@/repositories/mock/mock-transaction-repository";
import type {
  CashInCommitResult,
  CreateCashInInput,
  CreateCashInRecordPayload,
  ServiceResult,
} from "@/types";

export const CASH_IN_LIMITS = {
  CUSTOMER_NAME_MAX: 120,
  CONSOLIDATED_REF_MAX: 64,
  REMARKS_MAX: 300,
  SALES_COUNT_MAX: 100_000,
} as const;

export interface CashInServiceDependencies {
  authRepo: AuthRepository;
  catalogRepo: CatalogRepository;
  txRepo: TransactionRepository;
  dateProvider?: () => string;
}

export function createCashInService(deps: CashInServiceDependencies) {
  const getBusinessDate = deps.dateProvider ?? getCurrentBusinessDateIST;

  return {
    async createCashIn(
      input: CreateCashInInput
    ): Promise<ServiceResult<CashInCommitResult>> {
      try {
        // 1. Resolve authenticated actor from session (never trust UI actor/dept)
        const session = await deps.authRepo.getSession();
        if (!session) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Your session expired. Sign in again to save Cash In.",
            },
          };
        }
        if (input.openedBusinessDate !== getBusinessDate()) {
          return {ok:false,error:{code:"date_rollover",message:"The IST day changed. Reopen the form."}};
        }
        const admin = session.user.role === "admin";
        const departmentId = admin ? input.departmentId : session.user.departmentId;
        if (!session.user.active || !departmentId ||
            (!admin && ((input.businessDate && input.businessDate !== getBusinessDate()) ||
            (input.departmentId && input.departmentId !== departmentId)))) {
          return {ok:false,error:{code:"forbidden",message:"Check date and department access."}};
        }
        const businessDate = resolveEntryDate(session.user, input, getBusinessDate());
        if (businessDate !== input.openedBusinessDate && !input.previewRevision) {
          return {ok:false,error:{code:"invalid_input",message:"Review the backdated impact first."}};
        }

        // 3. Validate current closing status restrictions
        const [
          currentClosing,
          departments,
          categories,
          permissions,
        ] = await Promise.all([
          deps.txRepo.getDailyClosing(businessDate),
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listCategoryPermissions(),
        ]);

        if (!currentClosing || currentClosing.status === "locked") {
          return {
            ok: false,
            error: {
              code: "closed_day",
              message:
                "Daily closing is locked for today. New Cash In entries are not permitted.",
            },
          };
        }
        if (currentClosing?.status === "submitted") {
          return {
            ok: false,
            error: {
              code: "closed_day",
              message:
                "Daily closing has been submitted for Admin verification. New entries are paused unless returned to open.",
            },
          };
        }

        // 4. Validate category & department authorization
        const category = categories.find((c) => c.id === input.categoryId);
        if (
          !category ||
          !category.active ||
          category.departmentId !== departmentId ||
          !category.allowedTransactionTypes.includes("cash_in")
        ) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message:
                "Selected category is not authorized for Cash In in your department.",
            },
          };
        }

        const hasCashInPerm = permissions.some(
          (perm) =>
            perm.userId === session.user.id &&
            perm.categoryId === category.id &&
            perm.canCashIn
        );
        if (!admin && !hasCashInPerm) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message: "You do not have Cash In permission for this category.",
            },
          };
        }

        // 5. Validate collection mode authorization
        if (
          input.collectionMode !== "individual" &&
          input.collectionMode !== "consolidated"
        ) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Select a valid collection mode.",
            },
          };
        }
        if (
          input.collectionMode === "consolidated" &&
          !category.supportsConsolidatedCollection
        ) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message:
                "Consolidated collection mode is not available for this category.",
            },
          };
        }

        // 6. Exact integer-paise amount validation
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

        // 7. Conditional field validation (strip irrelevant fields strictly)
        let customerName: string | undefined;
        let consolidatedReference: string | undefined;
        let salesCount: number | undefined;

        if (input.collectionMode === "individual") {
          const trimmedName = (input.customerName ?? "").trim();
          if (!trimmedName) {
            return {
              ok: false,
              error: {
                code: "invalid_input",
                message: "Customer or patient name is required.",
              },
            };
          }
          if (trimmedName.length > CASH_IN_LIMITS.CUSTOMER_NAME_MAX) {
            return {
              ok: false,
              error: {
                code: "invalid_input",
                message: `Customer name cannot exceed ${CASH_IN_LIMITS.CUSTOMER_NAME_MAX} characters.`,
              },
            };
          }
          customerName = trimmedName;
        } else {
          const trimmedRef = (input.consolidatedReference ?? "").trim();
          if (!trimmedRef) {
            return {
              ok: false,
              error: {
                code: "invalid_input",
                message: "Consolidated collection reference is required.",
              },
            };
          }
          if (trimmedRef.length > CASH_IN_LIMITS.CONSOLIDATED_REF_MAX) {
            return {
              ok: false,
              error: {
                code: "invalid_input",
                message: `Collection reference cannot exceed ${CASH_IN_LIMITS.CONSOLIDATED_REF_MAX} characters.`,
              },
            };
          }
          if (input.confirmNoOverlap !== true) {
            return {
              ok: false,
              error: {
                code: "invalid_input",
                message:
                  "Confirm that no previously recorded collections are included.",
              },
            };
          }
          const rawSales = (input.salesCountInput ?? "").trim();
          if (rawSales) {
            if (!/^\d+$/.test(rawSales)) {
              return {
                ok: false,
                error: {
                  code: "invalid_input",
                  message: "Number of sales must be a positive whole number.",
                },
              };
            }
            const parsedSales = Number(rawSales);
            if (
              !Number.isSafeInteger(parsedSales) ||
              parsedSales < 1 ||
              parsedSales > CASH_IN_LIMITS.SALES_COUNT_MAX
            ) {
              return {
                ok: false,
                error: {
                  code: "invalid_input",
                  message: `Number of sales must be between 1 and ${CASH_IN_LIMITS.SALES_COUNT_MAX}.`,
                },
              };
            }
            salesCount = parsedSales;
          }
          consolidatedReference = trimmedRef;
        }

        const trimmedRemarks = (input.remarks ?? "").trim();
        if (trimmedRemarks.length > CASH_IN_LIMITS.REMARKS_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Remarks cannot exceed ${CASH_IN_LIMITS.REMARKS_MAX} characters.`,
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

        // 8. Revalidate session immediately before commit
        const confirmedSession = await deps.authRepo.getSession();
        if (
          !confirmedSession ||
          confirmedSession.user.id !== session.user.id ||
          !confirmedSession.user.active ||
          confirmedSession.user.role !== session.user.role ||
          confirmedSession.signedInAt !== session.signedInAt ||
          confirmedSession.sessionVersion !== session.sessionVersion
        ) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message:
                "Session changed while saving. Please sign in again before retrying.",
            },
          };
        }

        // 9. Commit atomically inside transaction repository
        const recordPayload: CreateCashInRecordPayload = {
          openedBusinessDate: input.openedBusinessDate,
          previewRevision: input.previewRevision,
          backdateReason: businessDate < input.openedBusinessDate ? input.backdateReason?.trim() : undefined,
          actorSignedInAt: confirmedSession.signedInAt,
          actorUserId: confirmedSession.user.id,
          actorName: confirmedSession.user.name,
          departmentId,
          categoryId: category.id,
          businessDate,
          amountPaise: amountResult.paise,
          collectionMode: input.collectionMode,
          ...(customerName ? { customerName } : {}),
          ...(consolidatedReference ? { consolidatedReference } : {}),
          ...(typeof salesCount === "number" ? { salesCount } : {}),
          ...(trimmedRemarks ? { remarks: trimmedRemarks } : {}),
          idempotencyKey,
        };

        const { transaction, wasIdempotentReplay } =
          await deps.txRepo.createCashInTransaction(recordPayload);

        // 10. Project safe Staff view & updated SharedCounterSnapshot from authoritative records
        const [todayTransactions, openingBalancePaise, previousClosing] =
          await Promise.all([
            deps.txRepo.listTransactionsByDate(businessDate),
            deps.txRepo.getOpeningBalanceForDate(businessDate),
            deps.txRepo.getDailyClosing(
              // Safe check for provisional opening status
              (() => {
                const [y, m, d] = businessDate.split("-").map(Number);
                return new Intl.DateTimeFormat("en-CA", {
                  timeZone: "Asia/Kolkata",
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }).format(new Date(Date.UTC(y, m - 1, d - 1, 6, 30, 0)));
              })()
            ),
          ]);

        const safeTx = projectOwnEntry({
          transaction,
          user: confirmedSession.user,
          businessDate,
          categoriesById: new Map(categories.map((c) => [c.id, c])),
          departmentsById: new Map(departments.map((d) => [d.id, d])),
          permissions,
        });

        if (!safeTx) {
          return {
            ok: false,
            error: {
              code: "unavailable",
              message: "Saved transaction could not be projected cleanly.",
            },
          };
        }

        const sharedCounter = computeSharedCounterSnapshot({
          businessDate,
          openingBalancePaise,
          transactions: todayTransactions,
          isProvisionalOpening: Boolean(
            previousClosing && previousClosing.status !== "locked"
          ),
        });

        return {
          ok: true,
          data: {
            transaction: safeTx,
            sharedCounter,
            wasIdempotentReplay,
          },
        };
      } catch (error) {
        if (error instanceof CatalogAuthorizationError) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message: error.message,
            },
          };
        }
        if (error instanceof ClosedDayMutationError) {
          return {
            ok: false,
            error: {
              code: "closed_day",
              message: error.message,
            },
          };
        }
        if (error instanceof DuplicateConsolidatedReferenceError) {
          return {
            ok: false,
            error: {
              code: "duplicate_reference",
              message: error.message,
            },
          };
        }
        if (error instanceof IdempotencyConflictError) {
          return {
            ok: false,
            error: {
              code: "duplicate_submission",
              message: error.message,
            },
          };
        }
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to save Cash In transaction.",
          },
        };
      }
    },
  };
}

export const cashInService = createCashInService({
  authRepo: authRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
});
