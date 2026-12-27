"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR, parseRupeesToPaise } from "@/lib/money";
import {
  expenseService,
  staffWorkspaceService,
} from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  toast,
  useSessionStore,
  validateReceiptAttachment,
} from "@/stores";
import type { AssignedCategorySummary, StaffDashboardData } from "@/types";
import {
  createEmptyExpenseValues,
  expenseFormSchema,
  type ExpenseFormValues,
} from "@/features/expense/schemas/expense-schema";

interface ContextFetchState {
  userId: string;
  businessDate: string;
  data: StaffDashboardData | null;
  error: string | null;
}

interface OpenedScopeState {
  userId: string;
  businessDate: string;
}

export interface SelectedReceiptDraft {
  userId: string;
  file: File;
  previewUrl: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `expense_${crypto.randomUUID()}`;
  }
  return `expense_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildSubmissionSignature(
  values: ExpenseFormValues,
  receipt: SelectedReceiptDraft | null
): string {
  return JSON.stringify({
    categoryId: values.categoryId.trim(),
    amountInput: values.amountInput.trim(),
    purpose: values.purpose.trim(),
    recipient: values.recipient.trim(),
    remarks: values.remarks.trim(),
    receiptName: receipt?.fileName ?? null,
    receiptSize: receipt?.sizeBytes ?? null,
  });
}

export function useExpenseForm() {
  const router = useRouter();
  const sessionUserId = useSessionStore(
    (state) => state.session?.user.id ?? null
  );
  const liveBusinessDate = useIstBusinessDate();

  const [openedScope, setOpenedScope] = React.useState<OpenedScopeState | null>(
    null
  );
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [contextState, setContextState] =
    React.useState<ContextFetchState | null>(null);
  const [receiptDraft, setReceiptDraft] =
    React.useState<SelectedReceiptDraft | null>(null);
  const [receiptError, setReceiptError] = React.useState<string | null>(null);
  const [isValidatingReceipt, setIsValidatingReceipt] = React.useState(false);

  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitErrorCode, setSubmitErrorCode] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = React.useState(false);

  const inFlightRef = React.useRef(false);
  const idempotencyKeyRef = React.useRef<string>(createIdempotencyKey());
  const lastSignatureRef = React.useRef<string | null>(null);
  const initializedUserRef = React.useRef<string | null>(null);
  const activePreviewUrlRef = React.useRef<string | null>(null);

  const openedBusinessDate =
    sessionUserId && openedScope?.userId === sessionUserId
      ? openedScope.businessDate
      : liveBusinessDate;

  const hasDateRollover = Boolean(
    sessionUserId &&
      openedScope?.userId === sessionUserId &&
      openedScope.businessDate !== liveBusinessDate
  );

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: createEmptyExpenseValues(),
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const watchedValues = useWatch({
    control: form.control,
  });

  // Clean up any dangling preview object URL on unmount or user sign-out
  React.useEffect(() => {
    return () => {
      if (activePreviewUrlRef.current) {
        URL.revokeObjectURL(activePreviewUrlRef.current);
        activePreviewUrlRef.current = null;
      }
    };
  }, [sessionUserId]);

  React.useEffect(() => {
    if (!sessionUserId) return;
    let cancelled = false;
    const expectedUserId = sessionUserId;
    const targetDate = openedBusinessDate;

    void staffWorkspaceService
      .getStaffDashboardData(targetDate)
      .then((result) => {
        if (cancelled) return;
        if (useSessionStore.getState().session?.user.id !== expectedUserId) {
          return;
        }

        setOpenedScope((prev) =>
          prev && prev.userId === expectedUserId
            ? prev
            : { userId: expectedUserId, businessDate: targetDate }
        );

        setContextState({
          userId: expectedUserId,
          businessDate: targetDate,
          data: result.ok ? result.data : null,
          error: result.ok ? null : result.error.message,
        });

        if (result.ok && initializedUserRef.current !== expectedUserId) {
          const defaultCategory =
            result.data.assignedCategories.find((c) => c.canExpense)?.id ?? "";
          initializedUserRef.current = expectedUserId;
          idempotencyKeyRef.current = createIdempotencyKey();
          lastSignatureRef.current = null;
          setSubmitError(null);
          setSubmitErrorCode(null);
          setReceiptError(null);
          setReceiptDraft(null);
          form.reset(createEmptyExpenseValues(defaultCategory));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sessionUserId, openedBusinessDate, refreshNonce, form]);

  React.useEffect(() => {
    function handleLedgerUpdate() {
      setRefreshNonce((n) => n + 1);
    }
    function handleStorageChange(event: StorageEvent) {
      if (event.key === DEMO_LEDGER_STORAGE_KEY || event.key === null) {
        setRefreshNonce((n) => n + 1);
      }
    }

    window.addEventListener(DEMO_LEDGER_EVENT, handleLedgerUpdate);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener(DEMO_LEDGER_EVENT, handleLedgerUpdate);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  const isContextReady = Boolean(
    sessionUserId &&
      contextState?.userId === sessionUserId &&
      contextState.businessDate === openedBusinessDate
  );

  const dashboardData = isContextReady ? contextState?.data ?? null : null;
  const loadError = isContextReady ? contextState?.error ?? null : null;

  const expenseCategories: AssignedCategorySummary[] = React.useMemo(
    () =>
      (dashboardData?.assignedCategories ?? []).filter(
        (category) => category.canExpense
      ),
    [dashboardData]
  );

  const selectedCategory = React.useMemo(
    () =>
      expenseCategories.find(
        (category) => category.id === watchedValues.categoryId
      ) ?? expenseCategories[0] ?? null,
    [expenseCategories, watchedValues.categoryId]
  );

  const activeReceipt =
    sessionUserId && receiptDraft?.userId === sessionUserId
      ? receiptDraft
      : null;

  const closingStatus = dashboardData?.operationalStatus.closingStatus ?? "open";
  const isDayBlocked =
    closingStatus === "locked" || closingStatus === "submitted";

  const blockedMessage = React.useMemo(() => {
    if (closingStatus === "locked") {
      return `Daily closing for ${formatBusinessDate(
        openedBusinessDate
      )} is locked. New expenses cannot be recorded today.`;
    }
    if (closingStatus === "submitted") {
      return `Daily closing for ${formatBusinessDate(
        openedBusinessDate
      )} has been submitted for Admin verification. New entries are paused unless returned to open.`;
    }
    return null;
  }, [closingStatus, openedBusinessDate]);

  const parsedAmountPreview = React.useMemo(() => {
    const raw = watchedValues.amountInput?.trim() ?? "";
    if (!raw) return null;
    const parsed = parseRupeesToPaise(raw);
    return parsed.ok ? parsed.paise : null;
  }, [watchedValues.amountInput]);

  const availableSharedBalancePaise =
    dashboardData?.sharedCounter.sharedCashBalancePaise ?? null;

  const estimatedRemainingBalancePaise = React.useMemo(() => {
    if (availableSharedBalancePaise === null || parsedAmountPreview === null) {
      return null;
    }
    return availableSharedBalancePaise - parsedAmountPreview;
  }, [availableSharedBalancePaise, parsedAmountPreview]);

  const exceedsAvailableBalancePreview = Boolean(
    estimatedRemainingBalancePaise !== null &&
      estimatedRemainingBalancePaise < 0
  );

  const hasUnsavedChanges = React.useMemo(() => {
    const amountFilled = Boolean(watchedValues.amountInput?.trim());
    const purposeFilled = Boolean(watchedValues.purpose?.trim());
    const recipientFilled = Boolean(watchedValues.recipient?.trim());
    const remarksFilled = Boolean(watchedValues.remarks?.trim());
    return (
      amountFilled ||
      purposeFilled ||
      recipientFilled ||
      remarksFilled ||
      Boolean(activeReceipt)
    );
  }, [watchedValues, activeReceipt]);

  React.useEffect(() => {
    if (!hasUnsavedChanges || isSubmitting) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasUnsavedChanges, isSubmitting]);

  const clearSubmitError = React.useCallback(() => {
    setSubmitError(null);
    setSubmitErrorCode(null);
  }, []);

  const reloadContext = React.useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  const acknowledgeDateRollover = React.useCallback(() => {
    if (!sessionUserId) return;
    const nextDate = liveBusinessDate;
    setOpenedScope({ userId: sessionUserId, businessDate: nextDate });
    idempotencyKeyRef.current = createIdempotencyKey();
    lastSignatureRef.current = null;
    setSubmitError(null);
    setSubmitErrorCode(null);
    setRefreshNonce((n) => n + 1);
  }, [sessionUserId, liveBusinessDate]);

  const handleSelectCategory = React.useCallback(
    (categoryId: string) => {
      form.setValue("categoryId", categoryId, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setSubmitError(null);
      setSubmitErrorCode(null);
    },
    [form]
  );

  const handleSelectReceipt = React.useCallback(
    async (file: File | null) => {
      if (!file || !sessionUserId) return;
      const expectedUserId = sessionUserId;
      setReceiptError(null);
      setSubmitError(null);
      setSubmitErrorCode(null);
      setIsValidatingReceipt(true);

      try {
        const result = await validateReceiptAttachment(file);
        if (useSessionStore.getState().session?.user.id !== expectedUserId) {
          return;
        }
        if (!result.ok) {
          setReceiptError(result.error);
          return;
        }

        const nextPreviewUrl = URL.createObjectURL(file);
        if (activePreviewUrlRef.current) {
          URL.revokeObjectURL(activePreviewUrlRef.current);
        }
        activePreviewUrlRef.current = nextPreviewUrl;

        setReceiptDraft({
          userId: expectedUserId,
          file,
          previewUrl: nextPreviewUrl,
          fileName: result.fileName,
          sizeBytes: result.sizeBytes,
          mimeType: result.mimeType,
        });
      } finally {
        setIsValidatingReceipt(false);
      }
    },
    [sessionUserId]
  );

  const handleRemoveReceipt = React.useCallback(() => {
    if (activePreviewUrlRef.current) {
      URL.revokeObjectURL(activePreviewUrlRef.current);
      activePreviewUrlRef.current = null;
    }
    setReceiptDraft(null);
    setReceiptError(null);
    setSubmitError(null);
    setSubmitErrorCode(null);
  }, []);

  const resetAllDraftState = React.useCallback(() => {
    if (activePreviewUrlRef.current) {
      URL.revokeObjectURL(activePreviewUrlRef.current);
      activePreviewUrlRef.current = null;
    }
    setReceiptDraft(null);
    setReceiptError(null);
    setSubmitError(null);
    setSubmitErrorCode(null);
    idempotencyKeyRef.current = createIdempotencyKey();
    lastSignatureRef.current = null;
    form.reset(createEmptyExpenseValues(expenseCategories[0]?.id ?? ""));
  }, [expenseCategories, form]);

  const handleCancelNavigation = React.useCallback(() => {
    if (isSubmitting) return;
    if (hasUnsavedChanges) {
      setLeaveConfirmOpen(true);
      return;
    }
    router.push("/staff");
  }, [hasUnsavedChanges, isSubmitting, router]);

  const confirmLeavePage = React.useCallback(() => {
    setLeaveConfirmOpen(false);
    resetAllDraftState();
    router.push("/staff");
  }, [resetAllDraftState, router]);

  const submitForm = React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void form.handleSubmit(async (values) => {
        if (inFlightRef.current || isSubmitting || isValidatingReceipt) return;

        if (isDayBlocked) {
          setSubmitError(
            blockedMessage ?? "New expenses are unavailable right now."
          );
          setSubmitErrorCode("closed_day");
          return;
        }
        if (hasDateRollover) {
          setSubmitError(
            `Business date changed to ${formatBusinessDate(
              liveBusinessDate
            )} (IST). Review the updated date before saving.`
          );
          setSubmitErrorCode("date_rollover");
          return;
        }

        const currentSignature = buildSubmissionSignature(values, activeReceipt);
        if (
          lastSignatureRef.current !== null &&
          lastSignatureRef.current !== currentSignature
        ) {
          idempotencyKeyRef.current = createIdempotencyKey();
        }
        lastSignatureRef.current = currentSignature;

        inFlightRef.current = true;
        setIsSubmitting(true);
        setSubmitError(null);
        setSubmitErrorCode(null);

        try {
          const result = await expenseService.createExpense({
            categoryId: values.categoryId,
            amountInput: values.amountInput,
            purpose: values.purpose,
            recipient: values.recipient,
            remarks: values.remarks,
            receiptFile: activeReceipt?.file ?? null,
            openedBusinessDate,
            idempotencyKey: idempotencyKeyRef.current,
          });

          if (!result.ok) {
            setSubmitError(result.error.message);
            setSubmitErrorCode(result.error.code);

            if (result.error.code === "insufficient_balance") {
              form.setError("amountInput", {
                type: "manual",
                message: result.error.message,
              });
            } else if (result.error.code === "receipt_storage_failed") {
              setReceiptError(result.error.message);
            } else if (
              result.error.code === "date_rollover" ||
              result.error.code === "closed_day"
            ) {
              setRefreshNonce((n) => n + 1);
            } else if (
              result.error.code === "forbidden" ||
              result.error.code === "unauthenticated"
            ) {
              setRefreshNonce((n) => n + 1);
              void useSessionStore.getState().syncSession();
            }
            return;
          }

          resetAllDraftState();
          toast({
            variant: "success",
            title: `Expense recorded (${result.data.transaction.referenceCode})`,
            description: `${result.data.transaction.categoryName} · ${formatINR(
              result.data.transaction.amountPaise
            )} deducted · Admin notified`,
          });
          router.push("/staff");
        } finally {
          inFlightRef.current = false;
          setIsSubmitting(false);
        }
      })(event);
    },
    [
      activeReceipt,
      blockedMessage,
      form,
      hasDateRollover,
      isDayBlocked,
      isSubmitting,
      isValidatingReceipt,
      liveBusinessDate,
      openedBusinessDate,
      resetAllDraftState,
      router,
    ]
  );

  return {
    form,
    isLoading: Boolean(sessionUserId) && !isContextReady,
    loadError,
    reloadContext,
    dashboardData,
    expenseCategories,
    selectedCategory,
    openedBusinessDate,
    liveBusinessDate,
    hasDateRollover,
    acknowledgeDateRollover,
    closingStatus,
    isDayBlocked,
    blockedMessage,
    parsedAmountPreview,
    availableSharedBalancePaise,
    estimatedRemainingBalancePaise,
    exceedsAvailableBalancePreview,
    activeReceipt,
    receiptError,
    isValidatingReceipt,
    hasUnsavedChanges,
    isSubmitting,
    submitError,
    submitErrorCode,
    clearSubmitError,
    leaveConfirmOpen,
    setLeaveConfirmOpen,
    handleSelectCategory,
    handleSelectReceipt,
    handleRemoveReceipt,
    handleCancelNavigation,
    confirmLeavePage,
    submitForm,
  };
}
