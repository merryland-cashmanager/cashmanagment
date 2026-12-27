"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR, parseRupeesToPaise } from "@/lib/money";
import { handoverService, SHARED_COUNTER_SOURCE_KEY } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  toast,
  useSessionStore,
} from "@/stores";
import type {
  AdminHandoverWorkspaceData,
  AdminSafeTransaction,
  MoneyAmount,
} from "@/types";
import {
  createEmptyHandoverValues,
  handoverFormSchema,
  type HandoverFormValues,
} from "@/features/handover/schemas/handover-schema";

export const HANDOVER_QUICK_AMOUNTS_PAISE: readonly MoneyAmount[] = [
  100_000, // ₹1,000
  500_000, // ₹5,000
  1_000_000, // ₹10,000
];

interface WorkspaceFetchState {
  userId: string;
  businessDate: string;
  data: AdminHandoverWorkspaceData | null;
  error: string | null;
}

interface OpenedScopeState {
  userId: string;
  businessDate: string;
}

export interface HandoverReviewSnapshot {
  amountInput: string;
  amountPaise: MoneyAmount;
  sourceKey: string;
  sourceLabel: string;
  availableBeforePaise: MoneyAmount;
  expectedRemainingPaise: MoneyAmount;
  remarks: string;
  adminName: string;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `handover_${crypto.randomUUID()}`;
  }
  return `handover_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatPaiseAsEditableRupees(paise: MoneyAmount): string {
  if (!Number.isSafeInteger(paise) || paise <= 0) return "";
  const whole = BigInt(paise) / BigInt(100);
  const cents = Number(BigInt(paise) % BigInt(100));
  if (cents === 0) {
    return whole.toString();
  }
  return `${whole.toString()}.${String(cents).padStart(2, "0")}`;
}

function buildSubmissionSignature(values: HandoverFormValues): string {
  return JSON.stringify({
    amountInput: values.amountInput.trim(),
    sourceKey: values.sourceKey.trim(),
    remarks: values.remarks.trim(),
    physicalReceiptConfirmed: values.physicalReceiptConfirmed,
  });
}

export function useHandover() {
  const router = useRouter();
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "admin" ? state.session.user.id : null
  );
  const liveBusinessDate = useIstBusinessDate();

  const [openedScope, setOpenedScope] = React.useState<OpenedScopeState | null>(
    null
  );
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [fetchState, setFetchState] =
    React.useState<WorkspaceFetchState | null>(null);

  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitErrorCode, setSubmitErrorCode] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [reviewSnapshot, setReviewSnapshot] =
    React.useState<HandoverReviewSnapshot | null>(null);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = React.useState(false);

  const [detailState, setDetailState] = React.useState<{
    scopeKey: string;
    open: boolean;
    isLoading: boolean;
    transaction: AdminSafeTransaction | null;
    error: string | null;
  }>({
    scopeKey: "",
    open: false,
    isLoading: false,
    transaction: null,
    error: null,
  });

  const inFlightRef = React.useRef(false);
  const idempotencyKeyRef = React.useRef<string>(createIdempotencyKey());
  const lastSignatureRef = React.useRef<string | null>(null);
  const initializedUserRef = React.useRef<string | null>(null);
  const detailReqRef = React.useRef(0);

  const openedBusinessDate =
    sessionUserId && openedScope?.userId === sessionUserId
      ? openedScope.businessDate
      : liveBusinessDate;

  const hasDateRollover = Boolean(
    sessionUserId &&
      openedScope?.userId === sessionUserId &&
      openedScope.businessDate !== liveBusinessDate
  );

  const form = useForm<HandoverFormValues>({
    resolver: zodResolver(handoverFormSchema),
    defaultValues: createEmptyHandoverValues(),
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const watchedValues = useWatch({
    control: form.control,
  });

  const scopeKey = sessionUserId ? `${sessionUserId}:${openedBusinessDate}` : "";

  React.useEffect(() => {
    if (!sessionUserId) {
      initializedUserRef.current = null;
      return;
    }

    let cancelled = false;
    const expectedUserId = sessionUserId;
    const targetDate = openedBusinessDate;

    void handoverService
      .getHandoverWorkspaceData(targetDate)
      .then((result) => {
        if (cancelled) return;
        const currentSession = useSessionStore.getState().session;
        if (
          !currentSession ||
          currentSession.user.role !== "admin" ||
          currentSession.user.id !== expectedUserId
        ) {
          return;
        }

        setOpenedScope((prev) =>
          prev && prev.userId === expectedUserId
            ? prev
            : { userId: expectedUserId, businessDate: targetDate }
        );

        setFetchState({
          userId: expectedUserId,
          businessDate: targetDate,
          data: result.ok ? result.data : null,
          error: result.ok ? null : result.error.message,
        });

        if (result.ok && initializedUserRef.current !== expectedUserId) {
          const defaultSource =
            result.data.sourceOptions.find(
              (o) => o.key === SHARED_COUNTER_SOURCE_KEY
            )?.key ??
            result.data.sourceOptions[0]?.key ??
            "";
          initializedUserRef.current = expectedUserId;
          idempotencyKeyRef.current = createIdempotencyKey();
          lastSignatureRef.current = null;
          setSubmitError(null);
          setSubmitErrorCode(null);
          setReviewSnapshot(null);
          form.reset(createEmptyHandoverValues(defaultSource));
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

  const isCurrentScope =
    Boolean(sessionUserId) &&
    fetchState?.userId === sessionUserId &&
    fetchState?.businessDate === openedBusinessDate;

  const data = isCurrentScope ? fetchState?.data ?? null : null;
  const loadError = isCurrentScope ? fetchState?.error ?? null : null;
  const isLoading = Boolean(sessionUserId) && !isCurrentScope;

  const isFormDirty = Boolean(
    (watchedValues.amountInput ?? "").trim().length > 0 ||
      (watchedValues.remarks ?? "").trim().length > 0 ||
      watchedValues.physicalReceiptConfirmed
  );

  React.useEffect(() => {
    if (!isFormDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isFormDirty]);

  const parsedAmount = React.useMemo(() => {
    const raw = (watchedValues.amountInput ?? "").trim();
    if (!raw) return null;
    const res = parseRupeesToPaise(raw);
    return res.ok ? res.paise : null;
  }, [watchedValues.amountInput]);

  const availableBalancePaise =
    data?.sharedCounter.sharedCashBalancePaise ?? 0;
  const closingStatus = data?.operationalStatus.closingStatus ?? "open";
  const isDayBlocked =
    closingStatus === "submitted" || closingStatus === "locked";

  const remainingAfterPreviewPaise =
    parsedAmount !== null ? availableBalancePaise - parsedAmount : null;
  const exceedsAvailableBalance =
    parsedAmount !== null && parsedAmount > availableBalancePaise;

  const invalidateIdempotencyForEdit = React.useCallback(() => {
    idempotencyKeyRef.current = createIdempotencyKey();
    lastSignatureRef.current = null;
    setSubmitError(null);
    setSubmitErrorCode(null);
  }, []);

  const setAmountInputWithReset = React.useCallback(
    (nextValue: string) => {
      form.setValue("amountInput", nextValue, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      });
      if (form.getValues("physicalReceiptConfirmed")) {
        form.setValue("physicalReceiptConfirmed", false, {
          shouldDirty: false,
          shouldValidate: false,
        });
      }
      invalidateIdempotencyForEdit();
    },
    [form, invalidateIdempotencyForEdit]
  );

  const setSourceKeyWithReset = React.useCallback(
    (nextSourceKey: string) => {
      form.setValue("sourceKey", nextSourceKey, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      });
      if (form.getValues("physicalReceiptConfirmed")) {
        form.setValue("physicalReceiptConfirmed", false, {
          shouldDirty: false,
          shouldValidate: false,
        });
      }
      invalidateIdempotencyForEdit();
    },
    [form, invalidateIdempotencyForEdit]
  );

  const setRemarksValue = React.useCallback(
    (nextRemarks: string) => {
      form.setValue("remarks", nextRemarks, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      });
      invalidateIdempotencyForEdit();
    },
    [form, invalidateIdempotencyForEdit]
  );

  const setPhysicalReceiptConfirmed = React.useCallback(
    (checked: boolean) => {
      form.setValue("physicalReceiptConfirmed", checked, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setSubmitError(null);
      setSubmitErrorCode(null);
    },
    [form]
  );

  const applyQuickAmount = React.useCallback(
    (paise: MoneyAmount) => {
      if (paise > availableBalancePaise || availableBalancePaise <= 0) return;
      setAmountInputWithReset(formatPaiseAsEditableRupees(paise));
    },
    [availableBalancePaise, setAmountInputWithReset]
  );

  const applyFullAvailableBalance = React.useCallback(() => {
    if (availableBalancePaise <= 0) return;
    setAmountInputWithReset(
      formatPaiseAsEditableRupees(availableBalancePaise)
    );
  }, [availableBalancePaise, setAmountInputWithReset]);

  const acknowledgeDateRollover = React.useCallback(() => {
    if (!sessionUserId) return;
    setReviewSnapshot(null);
    setOpenedScope({ userId: sessionUserId, businessDate: liveBusinessDate });
    setSubmitError(null);
    setSubmitErrorCode(null);
    form.setValue("physicalReceiptConfirmed", false, {
      shouldDirty: false,
      shouldValidate: false,
    });
    idempotencyKeyRef.current = createIdempotencyKey();
    lastSignatureRef.current = null;
    setRefreshNonce((n) => n + 1);
  }, [sessionUserId, liveBusinessDate, form]);

  const openConfirmationDialog = React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void form.handleSubmit((values) => {
        if (!data || isSubmitting) return;
        setSubmitError(null);
        setSubmitErrorCode(null);

        if (hasDateRollover) {
          setSubmitErrorCode("date_rollover");
          setSubmitError(
            `Business date changed to ${formatBusinessDate(
              liveBusinessDate
            )} (IST). Refresh before recording a handover.`
          );
          return;
        }

        if (isDayBlocked) {
          setSubmitErrorCode("closed_day");
          setSubmitError(
            closingStatus === "locked"
              ? "Daily closing is locked for today. New cash handovers are not permitted."
              : "Daily closing has been submitted for Admin verification. New handovers are paused unless returned to open."
          );
          return;
        }

        const amountCheck = parseRupeesToPaise(values.amountInput);
        if (!amountCheck.ok) {
          form.setError("amountInput", { message: amountCheck.error });
          return;
        }

        if (amountCheck.paise > availableBalancePaise) {
          const msg = `Handover exceeds available shared cash (${formatINR(
            availableBalancePaise
          )}).`;
          form.setError("amountInput", { message: msg });
          setSubmitErrorCode("insufficient_balance");
          setSubmitError(msg);
          return;
        }

        const selectedOption = data.sourceOptions.find(
          (opt) => opt.key === values.sourceKey
        );
        if (!selectedOption) {
          form.setError("sourceKey", {
            message: "Select who physically handed over this cash.",
          });
          return;
        }

        const sig = buildSubmissionSignature(values);
        if (lastSignatureRef.current && lastSignatureRef.current !== sig) {
          idempotencyKeyRef.current = createIdempotencyKey();
        }
        lastSignatureRef.current = sig;

        setReviewSnapshot({
          amountInput: values.amountInput.trim(),
          amountPaise: amountCheck.paise,
          sourceKey: selectedOption.key,
          sourceLabel: selectedOption.label,
          availableBeforePaise: availableBalancePaise,
          expectedRemainingPaise: availableBalancePaise - amountCheck.paise,
          remarks: values.remarks.trim(),
          adminName: data.adminUser.name,
        });
      })(event);
    },
    [
      form,
      data,
      isSubmitting,
      hasDateRollover,
      liveBusinessDate,
      isDayBlocked,
      closingStatus,
      availableBalancePaise,
    ]
  );

  const isReviewSnapshotStale = Boolean(
    reviewSnapshot &&
      (reviewSnapshot.availableBeforePaise !== availableBalancePaise ||
        isDayBlocked ||
        hasDateRollover)
  );

  const dismissStaleReviewAndReset = React.useCallback(() => {
    setReviewSnapshot(null);
    form.setValue("physicalReceiptConfirmed", false, {
      shouldDirty: false,
      shouldValidate: false,
    });
    idempotencyKeyRef.current = createIdempotencyKey();
    lastSignatureRef.current = null;
  }, [form]);

  const confirmHandover = React.useCallback(async () => {
    if (!reviewSnapshot || inFlightRef.current || isReviewSnapshotStale) {
      return;
    }
    const expectedUserId = sessionUserId;
    if (!expectedUserId) return;

    inFlightRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitErrorCode(null);

    try {
      const result = await handoverService.createHandover({
        reviewedBalancePaise: reviewSnapshot.availableBeforePaise,
        amountInput: reviewSnapshot.amountInput,
        sourceKey: reviewSnapshot.sourceKey,
        remarks: reviewSnapshot.remarks,
        physicalReceiptConfirmed: true,
        openedBusinessDate,
        idempotencyKey: idempotencyKeyRef.current,
      });

      const currentSession = useSessionStore.getState().session;
      if (
        !currentSession ||
        currentSession.user.role !== "admin" ||
        currentSession.user.id !== expectedUserId
      ) {
        setReviewSnapshot(null);
        return;
      }

      if (!result.ok) {
        setSubmitErrorCode(result.error.code);
        setSubmitError(result.error.message);
        if (
          result.error.code === "insufficient_balance" ||
          result.error.code === "closed_day" ||
          result.error.code === "date_rollover"
        ) {
          setRefreshNonce((n) => n + 1);
        }
        return;
      }

      // Close confirmation dialog, reset form & prepare clean next-handover key
      setReviewSnapshot(null);
      idempotencyKeyRef.current = createIdempotencyKey();
      lastSignatureRef.current = null;

      const defaultSource =
        data?.sourceOptions.find((o) => o.key === SHARED_COUNTER_SOURCE_KEY)
          ?.key ??
        data?.sourceOptions[0]?.key ??
        "";
      form.reset(createEmptyHandoverValues(defaultSource));
      setRefreshNonce((n) => n + 1);

      toast({
        variant: "success",
        title: `Cash handover recorded (${result.data.transaction.referenceCode})`,
        description: `${formatINR(
          result.data.transaction.amountPaise
        )} deducted. Shared counter balance: ${formatINR(
          result.data.sharedCounter.sharedCashBalancePaise
        )}.`,
      });
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
    }
  }, [
    reviewSnapshot,
    isReviewSnapshotStale,
    sessionUserId,
    openedBusinessDate,
    data,
    form,
  ]);

  const handleBackNavigation = React.useCallback(() => {
    if (isFormDirty) {
      setLeaveConfirmOpen(true);
      return;
    }
    router.push("/admin");
  }, [isFormDirty, router]);

  const confirmLeave = React.useCallback(() => {
    setLeaveConfirmOpen(false);
    router.push("/admin");
  }, [router]);

  const openHandoverDetail = React.useCallback(
    async (transactionId: string) => {
      const reqId = ++detailReqRef.current;
      const expectedUserId = sessionUserId;
      const currentScope = scopeKey;

      setDetailState({
        scopeKey: currentScope,
        open: true,
        isLoading: true,
        transaction: null,
        error: null,
      });

      const result = await handoverService.getAuthorizedHandoverDetail(
        transactionId,
        openedBusinessDate
      );

      if (reqId !== detailReqRef.current) return;
      const currentSession = useSessionStore.getState().session;
      if (
        !currentSession ||
        currentSession.user.role !== "admin" ||
        currentSession.user.id !== expectedUserId
      ) {
        return;
      }

      setDetailState({
        scopeKey: currentScope,
        open: true,
        isLoading: false,
        transaction: result.ok ? result.data : null,
        error: result.ok ? null : result.error.message,
      });
    },
    [sessionUserId, scopeKey, openedBusinessDate]
  );

  const closeHandoverDetail = React.useCallback(() => {
    detailReqRef.current += 1;
    setDetailState({
      scopeKey,
      open: false,
      isLoading: false,
      transaction: null,
      error: null,
    });
  }, [scopeKey]);

  const activeDetail = detailState.scopeKey === scopeKey ? detailState : null;

  return {
    form,
    watchedValues,
    data,
    openedBusinessDate,
    liveBusinessDate,
    hasDateRollover,
    isLoading,
    loadError,
    isSubmitting,
    submitError,
    submitErrorCode,
    availableBalancePaise,
    parsedAmount,
    remainingAfterPreviewPaise,
    exceedsAvailableBalance,
    isDayBlocked,
    closingStatus,
    reviewSnapshot,
    isReviewSnapshotStale,
    leaveConfirmOpen,
    setLeaveConfirmOpen,
    activeDetail,
    reload: () => setRefreshNonce((n) => n + 1),
    setAmountInputWithReset,
    setSourceKeyWithReset,
    setRemarksValue,
    setPhysicalReceiptConfirmed,
    applyQuickAmount,
    applyFullAvailableBalance,
    acknowledgeDateRollover,
    openConfirmationDialog,
    setReviewSnapshot,
    dismissStaleReviewAndReset,
    confirmHandover,
    handleBackNavigation,
    confirmLeave,
    openHandoverDetail,
    closeHandoverDetail,
  };
}
