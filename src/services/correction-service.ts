import { correctionRevision, downstreamBlock } from "@/lib/correction-review";
import { formatBusinessDate, getCurrentBusinessDateIST } from "@/lib/dates";
import {
  collectTransactionLineageIds,
  computeSharedCounterSnapshot,
  computeTransactionFingerprint,
  getClosingLifecycleStage,
  isTransactionEligibleForOrdinaryCorrection,
  toAdminSafeTransaction,
  toAuthorizedStaffTransaction,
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
  ClosingConflictError,
  DuplicateConsolidatedReferenceError,
  HistoricalPolicyBlockedError,
  IdempotencyConflictError,
  InsufficientCashBalanceError,
  StaleClosingSnapshotError,
  normalizeConsolidatedReference,
} from "@/repositories/mock/mock-transaction-repository";
import type {
  AdminCorrectionRequestsResult,
  CashTransaction,
  Category,
  CommitAdminCorrectionInput,
  CommitCorrectionResult,
  CorrectionImpactPreview,
  CorrectionRequest,
  Department,
  HistoricalCorrectionImpactPreview,
  PreviewCorrectionInput,
  RejectCorrectionRequestInput,
  ServiceResult,
  StaffCorrectionRequestInput,
  TransactionCorrectionFields,
  User,
} from "@/types";

export const CORRECTION_LIMITS = {
  REASON_MAX: 300,
  CUSTOMER_NAME_MAX: 120,
  CONSOLIDATED_REF_MAX: 64,
  PURPOSE_MAX: 160,
  RECIPIENT_MAX: 120,
  REMARKS_MAX: 300,
  MAX_SALES_COUNT: 100_000,
} as const;

export interface CorrectionServiceDependencies {
  authRepo: AuthRepository;
  catalogRepo: CatalogRepository;
  txRepo: TransactionRepository;
  dateProvider?: () => string;
}

export function createCorrectionService(deps: CorrectionServiceDependencies) {
  const getBusinessDate = deps.dateProvider ?? getCurrentBusinessDateIST;

  async function resolveActiveUser(): Promise<ServiceResult<User>> {
    const session = await deps.authRepo.getSession();
    if (!session) {
      return {
        ok: false,
        error: {
          code: "unauthenticated",
          message: "Your session expired. Sign in again to continue.",
        },
      };
    }
    if (!session.user.active) {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Inactive accounts cannot perform correction actions.",
        },
      };
    }
    return { ok: true, data: session.user };
  }

  async function resolveAuthorizedStaff(): Promise<ServiceResult<User>> {
    const res = await resolveActiveUser();
    if (!res.ok) return res;
    if (res.data.role !== "staff") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Only Staff accounts can submit Staff correction requests.",
        },
      };
    }
    return res;
  }

  async function resolveAuthorizedAdmin(): Promise<ServiceResult<User>> {
    const res = await resolveActiveUser();
    if (!res.ok) return res;
    if (res.data.role !== "admin") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message:
            "Only Owner / Admin can review, reject, or commit financial corrections.",
        },
      };
    }
    return res;
  }

  function validateProposedCorrectionFields(params: {
    originalTx: CashTransaction;
    kind: "reversal_and_replacement" | "reversal_only";
    input: PreviewCorrectionInput;
    categories: readonly Category[];
    users: readonly User[];
    departments: readonly Department[];
    allTransactions: readonly CashTransaction[];
  }):
    | { ok: true; fields: TransactionCorrectionFields; categoryName?: string }
    | { ok: false; code: "invalid_input" | "forbidden" | "duplicate_reference"; message: string } {
    const {
      originalTx,
      kind,
      input,
      categories,
      users,
      departments,
      allTransactions,
    } = params;

    if (kind !== "reversal_only" && kind !== "reversal_and_replacement") {
      return {ok:false,code:"invalid_input",message:"Invalid correction type."};
    }
    if (kind === "reversal_only") {
      return { ok: true, fields: {} };
    }

    const fields: TransactionCorrectionFields = {};
    let resolvedCategoryName: string | undefined;

    if (input.amountInput !== undefined && input.amountInput.trim().length > 0) {
      const parsed = parseRupeesToPaise(input.amountInput, { allowZero: false });
      if (!parsed.ok) {
        return { ok: false, code: "invalid_input", message: parsed.error };
      }
      fields.amountPaise = parsed.paise;
    } else {
      fields.amountPaise = originalTx.amountPaise;
    }

    if (originalTx.type === "cash_in" || originalTx.type === "expense") {
      const targetCatId = input.categoryId ?? originalTx.categoryId;
      const isKeepingOriginalCategory = targetCatId === originalTx.categoryId;
      const cat = categories.find((c) => c.id === targetCatId);
      if (isKeepingOriginalCategory) {
        // Preserve historical category reference during non-category corrections
        // even if the category was later deactivated or its usage changed.
        if (
          cat &&
          cat.departmentId !== originalTx.departmentId
        ) {
          return {
            ok: false,
            code: "forbidden",
            message: "Historical category department does not match transaction.",
          };
        }
        fields.categoryId = targetCatId ?? undefined;
        resolvedCategoryName =
          originalTx.categoryNameSnapshot ?? cat?.name ?? undefined;
      } else {
        if (
          !cat ||
          !cat.active ||
          cat.departmentId !== originalTx.departmentId ||
          !cat.allowedTransactionTypes.includes(originalTx.type)
        ) {
          return {
            ok: false,
            code: "forbidden",
            message:
              "Selected category is not authorized for this transaction type and department.",
          };
        }
        fields.categoryId = cat.id;
        resolvedCategoryName = cat.name;
      }
    }

    if (originalTx.type === "cash_in") {
      const mode = originalTx.collectionMode ?? "individual";
      fields.collectionMode = mode;

      if (mode === "individual") {
        const name = (input.customerName ?? originalTx.customerName ?? "").trim();
        if (!name) {
          return {
            ok: false,
            code: "invalid_input",
            message: "Customer / patient name is required.",
          };
        }
        if (name.length > CORRECTION_LIMITS.CUSTOMER_NAME_MAX) {
          return {
            ok: false,
            code: "invalid_input",
            message: `Customer / patient name must be ${CORRECTION_LIMITS.CUSTOMER_NAME_MAX} characters or fewer.`,
          };
        }
        fields.customerName = name;
      } else {
        const ref = (
          input.consolidatedReference ??
          originalTx.consolidatedReference ??
          ""
        ).trim();
        if (!ref) {
          return {
            ok: false,
            code: "invalid_input",
            message: "Consolidated collection reference is required.",
          };
        }
        if (ref.length > CORRECTION_LIMITS.CONSOLIDATED_REF_MAX) {
          return {
            ok: false,
            code: "invalid_input",
            message: `Consolidated reference must be ${CORRECTION_LIMITS.CONSOLIDATED_REF_MAX} characters or fewer.`,
          };
        }
        const normalizedRef = normalizeConsolidatedReference(ref);
        const lineageIds = collectTransactionLineageIds(
          originalTx.id,
          allTransactions
        );
        const dup = allTransactions.some(
          (tx) =>
            !lineageIds.has(tx.id) &&
            tx.type === "cash_in" &&
            tx.entryRole !== "reversal" &&
            !tx.supersededByCorrectionId &&
            tx.collectionMode === "consolidated" &&
            tx.departmentId === originalTx.departmentId &&
            tx.businessDate === originalTx.businessDate &&
            typeof tx.consolidatedReference === "string" &&
            normalizeConsolidatedReference(tx.consolidatedReference) ===
              normalizedRef
        );
        if (dup) {
          return {
            ok: false,
            code: "duplicate_reference",
            message:
              "Another effective consolidated collection already uses this reference for this department today.",
          };
        }
        fields.consolidatedReference = ref;

        const rawSales = (
          input.salesCountInput !== undefined
            ? input.salesCountInput
            : typeof originalTx.salesCount === "number"
              ? String(originalTx.salesCount)
              : ""
        ).trim();
        if (rawSales) {
          if (!/^\d+$/.test(rawSales)) {
            return {
              ok: false,
              code: "invalid_input",
              message: "Sales count must be a positive whole number.",
            };
          }
          const parsedCount = Number(rawSales);
          if (
            parsedCount < 1 ||
            parsedCount > CORRECTION_LIMITS.MAX_SALES_COUNT
          ) {
            return {
              ok: false,
              code: "invalid_input",
              message: `Sales count must be between 1 and ${CORRECTION_LIMITS.MAX_SALES_COUNT}.`,
            };
          }
          fields.salesCount = parsedCount;
        }
      }
    } else if (originalTx.type === "expense") {
      const purpose = (input.purpose ?? originalTx.purpose ?? "").trim();
      if (!purpose) {
        return {
          ok: false,
          code: "invalid_input",
          message: "Expense purpose is required.",
        };
      }
      if (purpose.length > CORRECTION_LIMITS.PURPOSE_MAX) {
        return {
          ok: false,
          code: "invalid_input",
          message: `Expense purpose must be ${CORRECTION_LIMITS.PURPOSE_MAX} characters or fewer.`,
        };
      }
      fields.purpose = purpose;

      const recipient = (
        input.recipient !== undefined ? input.recipient : originalTx.recipient ?? ""
      ).trim();
      if (recipient.length > CORRECTION_LIMITS.RECIPIENT_MAX) {
        return {
          ok: false,
          code: "invalid_input",
          message: `Recipient must be ${CORRECTION_LIMITS.RECIPIENT_MAX} characters or fewer.`,
        };
      }
      fields.recipient = recipient;
    } else if (originalTx.type === "handover") {
      const sourceKey = input.handoverSourceKey?.trim();
      if (sourceKey) {
        if (sourceKey === "shared_counter") {
          fields.handoverSourceType = "shared_counter";
          fields.sourceReference = "Shared Counter / All Staff";
        } else if (sourceKey.startsWith("staff:")) {
          const staffId = sourceKey.slice("staff:".length);
          const staff = users.find((u) => u.id === staffId && u.role === "staff");
          if (!staff) {
            return {
              ok: false,
              code: "invalid_input",
              message: "Selected handover source staff member not found.",
            };
          }
          const deptName = staff.departmentId
            ? departments.find((d) => d.id === staff.departmentId)?.name ??
              "Counter Staff"
            : "Counter Staff";
          fields.handoverSourceType = "staff";
          fields.handoverSourceUserId = staff.id;
          fields.sourceReference = `${staff.name} (${deptName})`;
        } else {
          return {
            ok: false,
            code: "invalid_input",
            message: "Invalid handover cash source selected.",
          };
        }
      }
    }

    const remarks = (
      input.remarks !== undefined ? input.remarks : originalTx.remarks ?? ""
    ).trim();
    if (remarks.length > CORRECTION_LIMITS.REMARKS_MAX) {
      return {
        ok: false,
        code: "invalid_input",
        message: `Remarks must be ${CORRECTION_LIMITS.REMARKS_MAX} characters or fewer.`,
      };
    }
    fields.remarks = remarks;

    // Confirm meaningful change exists for replacement
    const unchangedAmount =
      (fields.amountPaise ?? originalTx.amountPaise) === originalTx.amountPaise;
    const unchangedCategory =
      (fields.categoryId ?? originalTx.categoryId) === originalTx.categoryId;
    const unchangedCustomer =
      (fields.customerName ?? originalTx.customerName ?? "") ===
      (originalTx.customerName ?? "");
    const unchangedRef =
      (fields.consolidatedReference ?? originalTx.consolidatedReference ?? "") ===
      (originalTx.consolidatedReference ?? "");
    const unchangedSales =
      fields.salesCount === originalTx.salesCount;
    const unchangedPurpose =
      (fields.purpose ?? originalTx.purpose ?? "") ===
      (originalTx.purpose ?? "");
    const unchangedRecipient =
      (fields.recipient ?? originalTx.recipient ?? "") ===
      (originalTx.recipient ?? "");
    const unchangedRemarks =
      (fields.remarks ?? originalTx.remarks ?? "") ===
      (originalTx.remarks ?? "");
    const unchangedSource =
      !fields.sourceReference ||
      fields.sourceReference === (originalTx.sourceReference ?? "");

    if (
      unchangedAmount &&
      unchangedCategory &&
      unchangedCustomer &&
      unchangedRef &&
      unchangedSales &&
      unchangedPurpose &&
      unchangedRecipient &&
      unchangedRemarks &&
      unchangedSource
    ) {
      return {
        ok: false,
        code: "invalid_input",
        message:
          "Modify at least one field or choose Duplicate / Erroneous Reversal-Only.",
      };
    }

    return { ok: true, fields, categoryName: resolvedCategoryName };
  }

  return {
    async createStaffCorrectionRequest(
      input: StaffCorrectionRequestInput
    ): Promise<
      ServiceResult<{
        request: CorrectionRequest;
        notificationCreated: boolean;
        wasIdempotentReplay: boolean;
      }>
    > {
      try {
        const authResult = await resolveAuthorizedStaff();
        if (!authResult.ok) return authResult;
        const staff = authResult.data;

        const currentIstDate = getBusinessDate();
        if (input.openedBusinessDate !== currentIstDate) {
          return {
            ok: false,
            error: {
              code: "date_rollover",
              message: `Business date changed to ${formatBusinessDate(
                currentIstDate
              )} (IST). Reload current-day entries before requesting a correction.`,
            },
          };
        }

        const reason = input.reason.trim();
        if (!reason) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Provide a clear reason for requesting this correction.",
            },
          };
        }
        if (reason.length > CORRECTION_LIMITS.REASON_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Correction reason must be ${CORRECTION_LIMITS.REASON_MAX} characters or fewer.`,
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

        const [
          targetTx,
          allTransactions,
          departments,
          categories,
          permissions,
          users,
          currentClosing,
          recipientAdminUserId,
          requests,
          ops,
        ] = await Promise.all([
          deps.txRepo.getTransactionById(input.transactionId),
          deps.txRepo.listAllTransactions(),
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listCategoryPermissions(),
          deps.catalogRepo.listUsers(),
          deps.txRepo.getDailyClosing(currentIstDate),
          deps.catalogRepo.getPrimaryAdminRecipientId(),
          deps.txRepo.listCorrectionRequests(),
          deps.txRepo.listCorrectionOperations(),
        ]);

        if (!targetTx) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message: "Transaction record is unavailable or restricted.",
            },
          };
        }

        // Strict Staff ownership & current-day isolation
        const safeStaffTx = toAuthorizedStaffTransaction({
          transaction: targetTx,
          user: staff,
          businessDate: currentIstDate,
          categoriesById: new Map(categories.map((c) => [c.id, c])),
          departmentsById: new Map(departments.map((d) => [d.id, d])),
          permissions,
          correctionRequests: requests,
          correctionOperations: ops,
          closingStatus: currentClosing?.status ?? "open",
        });
        if (!safeStaffTx) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message:
                "You can only request corrections for your own eligible current-day Cash In or Expense transactions.",
            },
          };
        }

        if (currentClosing?.status === "locked") {
          return {
            ok: false,
            error: {
              code: "closed_day",
              message:
                "Today's daily closing is locked. Correction requests are disabled.",
            },
          };
        }
        if (currentClosing?.status === "submitted") {
          const isRecount = Boolean(currentClosing.recountRequested);
          return {
            ok: false,
            error: {
              code: "closed_day",
              message: isRecount
                ? "A physical cash recount is in progress for today's closing. Correction requests remain paused until closing verification completes."
                : "Daily closing is submitted for Admin verification. Correction requests are paused during closing review.",
            },
          };
        }

        // Check category authorization if changing category
        if (input.categoryId) {
          const hasPerm = permissions.some(
            (p) =>
              p.userId === staff.id &&
              p.categoryId === input.categoryId &&
              (targetTx.type === "cash_in" ? p.canCashIn : p.canExpense)
          );
          if (!hasPerm) {
            return {
              ok: false,
              error: {
                code: "forbidden",
                message: "Selected category is not assigned to your account.",
              },
            };
          }
        }

        const validation = validateProposedCorrectionFields({
          originalTx: targetTx,
          kind: input.kind,
          input: {
            originalTransactionId: targetTx.id,
            kind: input.kind,
            amountInput: input.amountInput,
            categoryId: input.categoryId,
            customerName: input.customerName,
            consolidatedReference: input.consolidatedReference,
            salesCountInput: input.salesCountInput,
            purpose: input.purpose,
            recipient: input.recipient,
            remarks: input.remarks,
          },
          categories,
          users,
          departments,
          allTransactions,
        });

        if (!validation.ok) {
          return {
            ok: false,
            error: { code: validation.code, message: validation.message },
          };
        }

        const confirmed = await resolveAuthorizedStaff();
        if (!confirmed.ok || confirmed.data.id !== staff.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed before saving correction request.",
            },
          };
        }

        const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
        try {
          const result = await deps.txRepo.createCorrectionRequestRecord({
            requestId: `cr_${Date.now()}_${suffix}`,
            notificationId: `ntf_cr_${Date.now()}_${suffix}`,
            recipientAdminUserId,
            originalTransactionId: targetTx.id,
            requestedByUserId: staff.id,
            requestedByName: staff.name,
            departmentId: targetTx.departmentId,
            businessDate: targetTx.businessDate,
            transactionType: targetTx.type as "cash_in" | "expense",
            kind: input.kind,
            proposedChanges: validation.fields,
            proposedCategoryName: validation.categoryName,
            reason,
            idempotencyKey,
          });
          return { ok: true, data: result };
        } catch (err) {
          if (err instanceof IdempotencyConflictError) {
            return {
              ok: false,
              error: { code: "duplicate_submission", message: err.message },
            };
          }
          if (
            err instanceof ClosedDayMutationError ||
            err instanceof HistoricalPolicyBlockedError
          ) {
            return {
              ok: false,
              error: { code: "closed_day", message: err.message },
            };
          }
          if (err instanceof ClosingConflictError) {
            return {
              ok: false,
              error: { code: "conflict", message: err.message },
            };
          }
          throw err;
        }
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to submit correction request.",
          },
        };
      }
    },

    async getAdminCorrectionRequests(): Promise<
      ServiceResult<AdminCorrectionRequestsResult>
    > {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const currentBusinessDate = getBusinessDate();
        const [requests, users] = await Promise.all([
          deps.txRepo.listCorrectionRequests(),
          deps.catalogRepo.listUsers(),
        ]);

        const sorted = [...requests].sort((a, b) =>
          a.requestedAt !== b.requestedAt
            ? a.requestedAt > b.requestedAt
              ? -1
              : 1
            : a.id > b.id
              ? -1
              : 1
        );

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading correction requests.",
            },
          };
        }

        return {
          ok: true,
          data: {
            currentBusinessDate,
            requests: sorted,
            pendingCount: sorted.filter((r) => r.status === "pending").length,
            staffMembers: users
              .filter((u) => u.role === "staff")
              .map((u) => ({
                id: u.id,
                name: u.name,
                displayLabel: u.displayLabel,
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
                : "Unable to load correction requests.",
          },
        };
      }
    },

    async rejectCorrectionRequest(
      input: RejectCorrectionRequestInput
    ): Promise<
      ServiceResult<{
        request: CorrectionRequest;
        wasIdempotentReplay: boolean;
      }>
    > {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const reason = input.reason.trim();
        if (!reason) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Provide a clear reason for rejecting this correction request.",
            },
          };
        }
        if (reason.length > CORRECTION_LIMITS.REASON_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Rejection reason must be ${CORRECTION_LIMITS.REASON_MAX} characters or fewer.`,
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

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed before rejecting request.",
            },
          };
        }

        try {
          const res = await deps.txRepo.rejectCorrectionRequestRecord({
            requestId: input.requestId,
            adminUserId: admin.id,
            adminName: admin.name,
            reason,
            idempotencyKey,
          });
          return { ok: true, data: res };
        } catch (err) {
          if (err instanceof IdempotencyConflictError) {
            return {
              ok: false,
              error: { code: "duplicate_submission", message: err.message },
            };
          }
          if (err instanceof ClosingConflictError) {
            return {
              ok: false,
              error: { code: "conflict", message: err.message },
            };
          }
          throw err;
        }
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to reject correction request.",
          },
        };
      }
    },

    async previewCorrectionImpact(
      input: PreviewCorrectionInput
    ): Promise<ServiceResult<CorrectionImpactPreview>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const [
          originalTx,
          allTransactions,
          allClosings,
          knownDates,
          users,
          categories,
          departments,
          ops,
          requests,
        ] = await Promise.all([
          deps.txRepo.getTransactionById(input.originalTransactionId),
          deps.txRepo.listAllTransactions(),
          deps.txRepo.listClosings(),
          deps.txRepo.listKnownBusinessDates(),
          deps.catalogRepo.listUsers(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listDepartments(),
          deps.txRepo.listCorrectionOperations(),
          deps.txRepo.listCorrectionRequests(),
        ]);

        if (!originalTx) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Original transaction not found.",
            },
          };
        }

        const opsById = new Map(ops.map((o) => [o.id, o]));
        const eligibility = isTransactionEligibleForOrdinaryCorrection(
          originalTx,
          opsById
        );
        if (!eligibility.eligible) {
          return {
            ok: false,
            error: {
              code: originalTx.type === "adjustment" ? "forbidden" : "conflict",
              message:
                eligibility.reason ?? "This transaction cannot be corrected.",
            },
          };
        }

        const validation = validateProposedCorrectionFields({
          originalTx,
          kind: input.kind,
          input,
          categories,
          users,
          departments,
          allTransactions,
        });
        if (!validation.ok) {
          return {
            ok: false,
            error: { code: validation.code, message: validation.message },
          };
        }

        const usersById = new Map(users.map((u) => [u.id, u]));
        const categoriesById = new Map(categories.map((c) => [c.id, c]));
        const departmentsById = new Map(departments.map((d) => [d.id, d]));
        const safeOriginal = toAdminSafeTransaction({
          transaction: originalTx,
          usersById,
          categoriesById,
          departmentsById,
          transactionsById: new Map(allTransactions.map((t) => [t.id, t])),
          correctionOperationsById: opsById,
          pendingRequestByTxId: new Map(
            requests
              .filter((r) => r.status === "pending")
              .map((r) => [r.originalTransactionId, r])
          ),
        });

        const dayOpeningPaise = await deps.txRepo.getOpeningBalanceForDate(
          originalTx.businessDate
        );
        const dayTxs = allTransactions.filter(
          (t) => t.businessDate === originalTx.businessDate
        );
        const daySnapBefore = computeSharedCounterSnapshot({
          businessDate: originalTx.businessDate,
          openingBalancePaise: dayOpeningPaise,
          transactions: dayTxs,
          isProvisionalOpening: false,
        });

        // Compute exact reversal and replacement signed impacts on counter balance
        const reversalDeltaPaise =
          originalTx.type === "cash_in"
            ? -originalTx.amountPaise
            : originalTx.amountPaise;

        const nextAmount =
          input.kind === "reversal_only"
            ? 0
            : validation.fields.amountPaise ?? originalTx.amountPaise;
        const replacementDeltaPaise =
          input.kind === "reversal_only"
            ? 0
            : originalTx.type === "cash_in"
              ? nextAmount
              : -nextAmount;

        const netBalanceDeltaPaise = reversalDeltaPaise + replacementDeltaPaise;
        const projectedDayBalancePaise =
          daySnapBefore.sharedCashBalancePaise + netBalanceDeltaPaise;
        const negativeBalanceBlocked =
          projectedDayBalancePaise < 0 &&
          (daySnapBefore.sharedCashBalancePaise >= 0 ||
            projectedDayBalancePaise <= daySnapBefore.sharedCashBalancePaise);

        const dayClosing =
          allClosings.find((c) => c.businessDate === originalTx.businessDate) ??
          null;
        const closingStatus = dayClosing?.status ?? "open";
        const closingLifecycle = getClosingLifecycleStage(dayClosing);

        const origCategoryName = safeOriginal.categoryName;
        const nextCategoryName = validation.categoryName ?? origCategoryName;
        const affectedCategorySummary =
          originalTx.type === "handover" || originalTx.type === "adjustment"
            ? "Shared Counter (no department category)"
            : input.kind === "reversal_only"
              ? `${origCategoryName} reduced by ${formatINR(originalTx.amountPaise)}`
              : origCategoryName === nextCategoryName
                ? `${origCategoryName}: ${formatINR(originalTx.amountPaise)} → ${formatINR(nextAmount)}`
                : `${origCategoryName} (-${formatINR(originalTx.amountPaise)}) → ${nextCategoryName} (+${formatINR(nextAmount)})`;

        const affectedStaffOrDepartmentSummary =
          originalTx.type === "handover"
            ? `Admin handover attribution (${safeOriginal.sourceReference ?? "Shared Counter"})`
            : `${safeOriginal.actorName} · ${safeOriginal.departmentName}`;

        let historicalImpact: HistoricalCorrectionImpactPreview | null = null;
        if (closingStatus === "locked" && dayClosing) {
          const laterDates = knownDates
            .filter((d) => d > originalTx.businessDate)
            .sort();
          const closingsMap = new Map(
            allClosings.map((c) => [c.businessDate, c])
          );
          historicalImpact = {
            isLockedHistoricalDate: true,
            businessDate: originalTx.businessDate,
            verifiedClosingBalancePaise:
              dayClosing.finalClosingBalancePaise ??
              dayClosing.verifiedCountPaise ??
              dayClosing.expectedClosingPaise,
            existingClosingAdjustmentPaise: dayClosing.adjustmentPaise ?? 0,
            proposedNetAccountingDeltaPaise: netBalanceDeltaPaise,
            verifiedPhysicalCashPreservedPaise:
              dayClosing.verifiedCountPaise ??
              dayClosing.finalClosingBalancePaise ??
              null,
            subsequentOpenedDates: laterDates.filter(
              (d) => (closingsMap.get(d)?.status ?? "open") === "open"
            ),
            subsequentSubmittedDates: laterDates.filter(
              (d) => closingsMap.get(d)?.status === "submitted"
            ),
            subsequentLockedDates: laterDates.filter(
              (d) => closingsMap.get(d)?.status === "locked"
            ),
            policyBlocked: true,
            policyBlockReason:
              "Locked historical correction policy awaits Owner sign-off: correcting a locked date's ledger entry does NOT revise verified physical cash counted on that date automatically, and requires an approved closing reconciliation revision policy before committing.",
          };
        }

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while calculating correction impact.",
            },
          };
        }

        return {
          ok: true,
          data: {
            reviewRevision: correctionRevision(allTransactions, allClosings, getBusinessDate(),
              originalTx.id, input.kind, validation.fields),
            downstreamBlockReason: downstreamBlock(allTransactions, allClosings, originalTx.businessDate, netBalanceDeltaPaise),
            originalTransaction: safeOriginal,
            kind: input.kind,
            isEligible: eligibility.eligible,
            eligibilityBlockReason: eligibility.reason,
            closingStatus,
            closingLifecycle,
            reversalDeltaPaise,
            replacementDeltaPaise,
            netBalanceDeltaPaise,
            currentDayExpectedBalancePaise: daySnapBefore.sharedCashBalancePaise,
            projectedDayBalancePaise,
            negativeBalanceBlocked,
            affectedCategorySummary,
            affectedStaffOrDepartmentSummary,
            historicalImpact,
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
                : "Unable to calculate correction preview.",
          },
        };
      }
    },

    async commitAdminCorrection(
      input: CommitAdminCorrectionInput
    ): Promise<ServiceResult<CommitCorrectionResult>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const currentIstDate = getBusinessDate();
        if (
          input.openedBusinessDate &&
          input.openedBusinessDate !== currentIstDate
        ) {
          return {
            ok: false,
            error: {
              code: "date_rollover",
              message: `Business date changed to ${formatBusinessDate(
                currentIstDate
              )} (IST). Refresh before committing correction.`,
            },
          };
        }

        const reason = input.reason.trim();
        if (!reason) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Mandatory correction reason is required.",
            },
          };
        }
        if (reason.length > CORRECTION_LIMITS.REASON_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Correction reason must be ${CORRECTION_LIMITS.REASON_MAX} characters or fewer.`,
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
          originalTx,
          allTransactions,
          dayClosing,
          users,
          categories,
          departments,
          ops,
          requests,
        ] = await Promise.all([
          deps.txRepo.getTransactionById(input.originalTransactionId),
          deps.txRepo.listAllTransactions(),
          deps.txRepo
            .getTransactionById(input.originalTransactionId)
            .then((tx) =>
              tx ? deps.txRepo.getDailyClosing(tx.businessDate) : null
            ),
          deps.catalogRepo.listUsers(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listDepartments(),
          deps.txRepo.listCorrectionOperations(),
          deps.txRepo.listCorrectionRequests(),
        ]);

        if (!originalTx) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Original transaction could not be found.",
            },
          };
        }

        const hasExistingOpKey = ops.some(
          (o) => o.idempotencyKey === idempotencyKey
        );
        if (!hasExistingOpKey) {
          const opsById = new Map(ops.map((o) => [o.id, o]));
          const eligibility = isTransactionEligibleForOrdinaryCorrection(
            originalTx,
            opsById
          );
          if (!eligibility.eligible) {
            return {
              ok: false,
              error: {
                code: "conflict",
                message:
                  eligibility.reason ?? "This transaction cannot be corrected.",
              },
            };
          }

          if (dayClosing?.status === "locked") {
            return {
              ok: false,
              error: {
                code: "policy_blocked",
                message:
                  "Locked historical business-day transactions cannot be modified until the historical correction & closing revision policy is approved by the Owner.",
              },
            };
          }
          if (dayClosing?.status === "submitted") {
            const isRecount = Boolean(dayClosing.recountRequested);
            return {
              ok: false,
              error: {
                code: "closed_day",
                message: isRecount
                  ? "A physical cash recount is currently required for this business date. Ordinary transaction corrections remain paused until closing verification completes."
                  : "Daily closing is awaiting Admin verification. Direct correction is paused to protect the submitted physical count snapshot.",
              },
            };
          }
        }

        const validation = validateProposedCorrectionFields({
          originalTx,
          kind: input.kind,
          input,
          categories,
          users,
          departments,
          allTransactions,
        });
        if (!validation.ok) {
          return {
            ok: false,
            error: { code: validation.code, message: validation.message },
          };
        }

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed before committing correction.",
            },
          };
        }

        const expectedFingerprint =
          input.expectedOriginalUpdatedFingerprint ??
          computeTransactionFingerprint(originalTx);
        const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();

        let repoRes: {
          operation: import("@/types").CorrectionOperation;
          originalTransaction: CashTransaction;
          reversalTransaction: CashTransaction;
          replacementTransaction: CashTransaction | null;
          resolvedRequestId: string | null;
          wasIdempotentReplay: boolean;
        };
        try {
          repoRes = await deps.txRepo.commitCorrectionRecord({
            operationId: `op_cor_${Date.now()}_${suffix}`,
            reversalTransactionId: `tx_rev_${Date.now()}_${suffix}`,
            replacementTransactionId:
              input.kind === "reversal_and_replacement"
                ? `tx_rep_${Date.now()}_${suffix}`
                : null,
            originalTransactionId: originalTx.id,
            reviewRevision: input.reviewRevision,
            expectedFingerprint,
            kind: input.kind,
            adminUserId: admin.id,
            adminName: admin.name,
            reason,
            correctedFields: validation.fields,
            requestId: input.requestId,
            idempotencyKey,
          });
        } catch (err) {
          if (err instanceof IdempotencyConflictError) {
            return {
              ok: false,
              error: { code: "duplicate_submission", message: err.message },
            };
          }
          if (err instanceof DuplicateConsolidatedReferenceError) {
            return {
              ok: false,
              error: { code: "duplicate_reference", message: err.message },
            };
          }
          if (err instanceof InsufficientCashBalanceError) {
            return {
              ok: false,
              error: { code: "insufficient_balance", message: err.message },
            };
          }
          if (err instanceof HistoricalPolicyBlockedError) {
            return {
              ok: false,
              error: { code: "policy_blocked", message: err.message },
            };
          }
          if (err instanceof ClosedDayMutationError) {
            return {
              ok: false,
              error: { code: "closed_day", message: err.message },
            };
          }
          if (
            err instanceof StaleClosingSnapshotError ||
            err instanceof ClosingConflictError
          ) {
            return {
              ok: false,
              error: { code: "conflict", message: err.message },
            };
          }
          throw err;
        }

        const [
          updatedAllTxs,
          updatedOpeningPaise,
          updatedClosings,
          updatedOps,
          updatedReqs,
        ] = await Promise.all([
          deps.txRepo.listAllTransactions(),
          deps.txRepo.getOpeningBalanceForDate(originalTx.businessDate),
          deps.txRepo.listClosings(),
          deps.txRepo.listCorrectionOperations(),
          deps.txRepo.listCorrectionRequests(),
        ]);

        const sharedCounter = computeSharedCounterSnapshot({
          businessDate: originalTx.businessDate,
          openingBalancePaise: updatedOpeningPaise,
          transactions: updatedAllTxs,
          isProvisionalOpening: updatedClosings.some(
            (c) =>
              c.businessDate < originalTx.businessDate && c.status !== "locked"
          ),
        });

        const usersById = new Map(users.map((u) => [u.id, u]));
        const categoriesById = new Map(categories.map((c) => [c.id, c]));
        const departmentsById = new Map(departments.map((d) => [d.id, d]));
        const txById = new Map(updatedAllTxs.map((t) => [t.id, t]));
        const opById = new Map(updatedOps.map((o) => [o.id, o]));
        const pendingByTxId = new Map(
          (updatedReqs.length ? updatedReqs : requests)
            .filter((r) => r.status === "pending")
            .map((r) => [r.originalTransactionId, r])
        );

        const toSafe = (tx: CashTransaction) =>
          toAdminSafeTransaction({
            transaction: tx,
            usersById,
            categoriesById,
            departmentsById,
            transactionsById: txById,
            correctionOperationsById: opById,
            pendingRequestByTxId: pendingByTxId,
          });

        const confirmedAfter = await resolveAuthorizedAdmin();
        if (!confirmedAfter.ok || confirmedAfter.data.id !== admin.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session ended while finalizing correction.",
            },
          };
        }

        return {
          ok: true,
          data: {
            operation: repoRes.operation,
            originalTransaction: toSafe(repoRes.originalTransaction),
            reversalTransaction: toSafe(repoRes.reversalTransaction),
            replacementTransaction: repoRes.replacementTransaction
              ? toSafe(repoRes.replacementTransaction)
              : null,
            sharedCounter,
            resolvedRequestId: repoRes.resolvedRequestId,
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
                : "Unable to commit correction.",
          },
        };
      }
    },
  };
}

export const correctionService = createCorrectionService({
  authRepo: authRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
});
