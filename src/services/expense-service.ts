import { resolveEntryDate } from "@/lib/entry-impact";
import { addDaysToBusinessDate, getCurrentBusinessDateIST } from "@/lib/dates";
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
  IdempotencyConflictError,
  InsufficientCashBalanceError,
} from "@/repositories/mock/mock-transaction-repository";
import {
  buildReceiptStorageKey,
  RECEIPT_MAX_BYTES,
  receiptStorageAdapter,
  validateReceiptAttachment,
  type ReceiptStorageAdapter,
} from "@/stores/receipt-storage";
import type {
  CreateExpenseInput,
  CreateExpenseRecordPayload,
  ExpenseCommitResult,
  ReceiptAttachmentMetadata,
  ReceiptMimeType,
  ServiceResult,
} from "@/types";

/**
 * Documented provisional UI text and binary limits pending owner confirmation.
 */
export const EXPENSE_LIMITS = {
  PURPOSE_MAX: 160,
  RECIPIENT_MAX: 120,
  REMARKS_MAX: 300,
  RECEIPT_MAX_BYTES,
} as const;

export interface ExpenseServiceDependencies {
  authRepo: AuthRepository;
  catalogRepo: CatalogRepository;
  txRepo: TransactionRepository;
  receiptStorage?: ReceiptStorageAdapter;
  dateProvider?: () => string;
}

export function createExpenseService(deps: ExpenseServiceDependencies) {
  const getBusinessDate = deps.dateProvider ?? getCurrentBusinessDateIST;
  const receiptStorage = deps.receiptStorage ?? receiptStorageAdapter;

  return {
    async createExpense(
      input: CreateExpenseInput
    ): Promise<ServiceResult<ExpenseCommitResult>> {
      let stagedAttachmentId: string | null = null;

      try {
        // 1. Resolve authenticated actor strictly from session
        const session = await deps.authRepo.getSession();
        if (!session) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Your session expired. Sign in again to save Expense.",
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

        const previousDate = addDaysToBusinessDate(businessDate,-1);
        // 3. Load authoritative catalog, closing state, and shared counter data
        const [
          currentClosing,
          previousClosing,
          departments,
          categories,
          permissions,
          todayTransactions,
          openingBalancePaise,
          adminRecipientId,
        ] = await Promise.all([
          deps.txRepo.getDailyClosing(businessDate),
          deps.txRepo.getDailyClosing(previousDate),
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listCategoryPermissions(),
          deps.txRepo.listTransactionsByDate(businessDate),
          deps.txRepo.getOpeningBalanceForDate(businessDate),
          deps.catalogRepo.getPrimaryAdminRecipientId(),
        ]);

        // 4. Reject expenses on locked or submitted closings
        if (!currentClosing || currentClosing.status === "locked") {
          return {
            ok: false,
            error: {
              code: "closed_day",
              message:
                "Daily closing is locked for today. New expenses are not permitted.",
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

        // 5. Validate Expense category authorization (never allow collection-only categories)
        const department =
          departments.find((d) => d.id === departmentId) ?? null;
        if (!department || !department.active) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message: "Your assigned department is inactive or unavailable.",
            },
          };
        }

        const category = categories.find((c) => c.id === input.categoryId);
        if (
          !category ||
          !category.active ||
          category.departmentId !== departmentId ||
          !category.allowedTransactionTypes.includes("expense")
        ) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message:
                "Selected category is not authorized for Expense entries in your department.",
            },
          };
        }

        const hasExpensePerm = permissions.some(
          (perm) =>
            perm.userId === session.user.id &&
            perm.categoryId === category.id &&
            perm.canExpense
        );
        if (!admin && !hasExpensePerm) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message: "You do not have Expense permission for this category.",
            },
          };
        }

        // 6. Validate exact integer paise amount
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

        // 7. Validate required purpose & optional recipient / remarks
        const trimmedPurpose = input.purpose.trim();
        if (!trimmedPurpose) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Expense purpose is required.",
            },
          };
        }
        if (trimmedPurpose.length > EXPENSE_LIMITS.PURPOSE_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Expense purpose must be ${EXPENSE_LIMITS.PURPOSE_MAX} characters or fewer.`,
            },
          };
        }

        const trimmedRecipient = (input.recipient ?? "").trim();
        if (trimmedRecipient.length > EXPENSE_LIMITS.RECIPIENT_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Paid To / recipient must be ${EXPENSE_LIMITS.RECIPIENT_MAX} characters or fewer.`,
            },
          };
        }

        const trimmedRemarks = (input.remarks ?? "").trim();
        if (trimmedRemarks.length > EXPENSE_LIMITS.REMARKS_MAX) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `Remarks must be ${EXPENSE_LIMITS.REMARKS_MAX} characters or fewer.`,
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

        // 8. Validate optional receipt file before persistence
        let validatedReceipt: {
          mimeType: ReceiptMimeType;
          sizeBytes: number;
          fileName: string;
          blob: Blob;
        } | null = null;

        if (input.receiptFile) {
          const check = await validateReceiptAttachment(input.receiptFile);
          if (!check.ok) {
            return {
              ok: false,
              error: {
                code: "invalid_input",
                message: check.error,
              },
            };
          }
          validatedReceipt = {
            mimeType: check.mimeType,
            sizeBytes: check.sizeBytes,
            fileName: check.fileName,
            blob: input.receiptFile,
          };
        }

        const categoriesById = new Map(categories.map((c) => [c.id, c]));
        const departmentsById = new Map(departments.map((d) => [d.id, d]));
        const isProvisionalOpening = Boolean(
          previousClosing && previousClosing.status !== "locked"
        );

        // 9. Pre-check idempotency BEFORE writing receipt blob to IndexedDB
        const idempotencyPrecheck = await deps.txRepo.checkExpenseIdempotency(
          idempotencyKey,
          {
            backdateReason: businessDate < input.openedBusinessDate ? input.backdateReason?.trim() : undefined,
            actorUserId: session.user.id,
            departmentId: department.id,
            categoryId: category.id,
            businessDate,
            amountPaise: amountResult.paise,
            purpose: trimmedPurpose,
            recipient: trimmedRecipient || undefined,
            remarks: trimmedRemarks || undefined,
            receiptFileName: validatedReceipt?.fileName,
            receiptSizeBytes: validatedReceipt?.sizeBytes,
          }
        );

        if (idempotencyPrecheck.status === "conflict") {
          return {
            ok: false,
            error: {
              code: "duplicate_submission",
              message:
                "This submission key was already used for a different expense.",
            },
          };
        }

        if (idempotencyPrecheck.status === "replay") {
          const safeReplay = projectOwnEntry({
            transaction: idempotencyPrecheck.transaction,
            user: session.user,
            businessDate,
            categoriesById,
            departmentsById,
            permissions,
          });
          if (!safeReplay) {
            return {
              ok: false,
              error: {
                code: "unavailable",
                message: "Committed expense record could not be projected cleanly.",
              },
            };
          }
          const sharedCounter = computeSharedCounterSnapshot({
            businessDate,
            openingBalancePaise,
            transactions: todayTransactions,
            isProvisionalOpening,
          });
          return {
            ok: true,
            data: {
              transaction: safeReplay,
              sharedCounter,
              notificationCreated: false,
              notificationId: idempotencyPrecheck.notificationId,
              wasIdempotentReplay: true,
            },
          };
        }

        // 10. Safeguard pre-check on available shared cash balance (never personal cash in)
        const preSnapshot = computeSharedCounterSnapshot({
          businessDate,
          openingBalancePaise,
          transactions: todayTransactions,
          isProvisionalOpening,
        });
        if (amountResult.paise > preSnapshot.sharedCashBalancePaise) {
          return {
            ok: false,
            error: {
              code: "insufficient_balance",
              message: "Expense amount exceeds the available shared cash balance.",
            },
          };
        }

        if (!adminRecipientId) {
          return {
            ok: false,
            error: {
              code: "unavailable",
              message:
                "Unable to resolve Admin notification recipient for expense audit.",
            },
          };
        }

        // 11. Stage receipt binary in IndexedDB first (preserving ledger on failure)
        const uniqueSuffix = Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase();
        const transactionId = `tx_ex_${Date.now()}_${uniqueSuffix}`;
        let receiptMetadata: ReceiptAttachmentMetadata | undefined;

        if (validatedReceipt) {
          const attachmentId = `rcpt_${Date.now()}_${uniqueSuffix}`;
          const createdAt = new Date().toISOString();
          try {
            await receiptStorage.saveReceipt({
              attachmentId,
              blob: validatedReceipt.blob,
              mimeType: validatedReceipt.mimeType,
              fileName: validatedReceipt.fileName,
              sizeBytes: validatedReceipt.sizeBytes,
              createdAt,
            });
            stagedAttachmentId = attachmentId;
          } catch (storageErr) {
            return {
              ok: false,
              error: {
                code: "receipt_storage_failed",
                message:
                  storageErr instanceof Error
                    ? storageErr.message
                    : "Unable to persist receipt image locally. Retry or remove the receipt to save.",
              },
            };
          }

          receiptMetadata = {
            id: attachmentId,
            transactionId,
            fileName: validatedReceipt.fileName,
            mimeType: validatedReceipt.mimeType,
            sizeBytes: validatedReceipt.sizeBytes,
            storageKey: buildReceiptStorageKey(attachmentId),
            createdAt,
          };
        }

        // 12. Revalidate authenticated session immediately before atomic ledger + notification commit
        const confirmedSession = await deps.authRepo.getSession();
        if (
          !confirmedSession ||
          confirmedSession.user.id !== session.user.id ||
          !confirmedSession.user.active ||
          confirmedSession.user.role !== session.user.role ||
          confirmedSession.signedInAt !== session.signedInAt ||
          confirmedSession.sessionVersion !== session.sessionVersion
        ) {
          if (stagedAttachmentId) {
            await receiptStorage
              .deleteReceipt(stagedAttachmentId)
              .catch(() => {});
            stagedAttachmentId = null;
          }
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message:
                "Session changed while saving. Please sign in again before retrying.",
            },
          };
        }

        const recordPayload: CreateExpenseRecordPayload = {
          transactionId,
          openedBusinessDate: input.openedBusinessDate,
          previewRevision: input.previewRevision,
          backdateReason: businessDate < input.openedBusinessDate ? input.backdateReason?.trim() : undefined,
          actorSignedInAt: confirmedSession.signedInAt,
          actorUserId: confirmedSession.user.id,
          actorName: confirmedSession.user.name,
          departmentId: department.id,
          departmentName: department.name,
          categoryId: category.id,
          categoryName: category.name,
          recipientAdminUserId: adminRecipientId,
          businessDate,
          amountPaise: amountResult.paise,
          purpose: trimmedPurpose,
          ...(trimmedRecipient ? { recipient: trimmedRecipient } : {}),
          ...(trimmedRemarks ? { remarks: trimmedRemarks } : {}),
          ...(receiptMetadata ? { receiptAttachment: receiptMetadata } : {}),
          idempotencyKey,
        };

        const commitResult =
          await deps.txRepo.createExpenseTransaction(recordPayload);

        if (commitResult.wasIdempotentReplay && stagedAttachmentId &&
            commitResult.transaction.receiptAttachment?.id !== stagedAttachmentId) {
          await receiptStorage.deleteReceipt(stagedAttachmentId).catch(() => {});
        }
        // The durable receipt belongs to the winning submission.
        stagedAttachmentId = null;

        const updatedTransactions = await deps.txRepo.listTransactionsByDate(
          businessDate
        );
        const safeTx = projectOwnEntry({
          transaction: commitResult.transaction,
          user: confirmedSession.user,
          businessDate,
          categoriesById,
          departmentsById,
          permissions,
        });

        if (!safeTx) {
          return {
            ok: false,
            error: {
              code: "unavailable",
              message: "Saved expense could not be projected cleanly.",
            },
          };
        }

        const sharedCounter = computeSharedCounterSnapshot({
          businessDate,
          openingBalancePaise,
          transactions: updatedTransactions,
          isProvisionalOpening,
        });

        return {
          ok: true,
          data: {
            transaction: safeTx,
            sharedCounter,
            notificationCreated: commitResult.notificationCreated,
            notificationId: commitResult.notificationId,
            wasIdempotentReplay: commitResult.wasIdempotentReplay,
          },
        };
      } catch (error) {
        // Compensate any staged receipt blob if ledger commit failed
        if (stagedAttachmentId) {
          await receiptStorage
            .deleteReceipt(stagedAttachmentId)
            .catch(() => {});
          stagedAttachmentId = null;
        }

        if (error instanceof CatalogAuthorizationError) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message: error.message,
            },
          };
        }
        if (error instanceof InsufficientCashBalanceError) {
          return {
            ok: false,
            error: {
              code: "insufficient_balance",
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
                : "Unable to save Expense transaction.",
          },
        };
      }
    },
  };
}

export const expenseService = createExpenseService({
  authRepo: authRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
});
