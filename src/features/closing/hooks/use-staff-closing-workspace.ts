"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR, parseRupeesToPaise } from "@/lib/money";
import { closingService } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  toast,
  useSessionStore,
} from "@/stores";
import type { MoneyAmount, StaffClosingWorkspaceData } from "@/types";
import {
  buildClosingSubmissionSchema,
  createEmptyClosingSubmissionValues,
  type ClosingSubmissionFormValues,
} from "@/features/closing/schemas/closing-schema";

interface WorkspaceFetchState {
  scopeKey: string;
  data: StaffClosingWorkspaceData | null;
  error: string | null;
}

export interface StaffClosingReviewSnapshot {
  actualCashInput: string;
  actualCountedPaise: MoneyAmount;
  reviewedExpectedPaise: MoneyAmount;
  differencePaise: MoneyAmount;
  remarks: string;
  businessDate: string;
  submittingUserName: string;
  isRecountSubmission: boolean;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `cls_sub_${crypto.randomUUID()}`;
  }
  return `cls_sub_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function useStaffClosingWorkspace() {
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "staff" ? state.session.user.id : null
  );
  const liveBusinessDate = useIstBusinessDate();

  const [openedScope, setOpenedScope] = React.useState<{
    userId: string;
    businessDate: string;
  } | null>(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [fetchState, setFetchState] =
    React.useState<WorkspaceFetchState | null>(null);

  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitErrorCode, setSubmitErrorCode] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [reviewSnapshot, setReviewSnapshot] =
    React.useState<StaffClosingReviewSnapshot | null>(null);

  const inFlightRef = React.useRef(false);
  const idempotencyKeyRef = React.useRef<string>(createIdempotencyKey());
  const lastSignatureRef = React.useRef<string | null>(null);
  const initializedScopeRef = React.useRef<string | null>(null);

  const openedBusinessDate =
    sessionUserId && openedScope?.userId === sessionUserId
      ? openedScope.businessDate
      : liveBusinessDate;

  const hasDateRollover = Boolean(
    sessionUserId &&
      openedScope?.userId === sessionUserId &&
      openedScope.businessDate !== liveBusinessDate
  );

  const scopeKey = sessionUserId ? `${sessionUserId}:${openedBusinessDate}` : "";

  const currentData =
    scopeKey && fetchState?.scopeKey === scopeKey ? fetchState.data : null;
  const expectedCashPaise =
    currentData?.sharedCounter.sharedCashBalancePaise ?? 0;

  const formResolver = React.useMemo(
    () => zodResolver(buildClosingSubmissionSchema(expectedCashPaise)),
    [expectedCashPaise]
  );

  const form = useForm<ClosingSubmissionFormValues>({
    resolver: formResolver,
    defaultValues: createEmptyClosingSubmissionValues(),
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const watchedValues = useWatch({ control: form.control });

  React.useEffect(() => {
    if (!sessionUserId || !scopeKey) {
      initializedScopeRef.current = null;
      return;
    }

    let cancelled = false;
    const expectedUserId = sessionUserId;
    const targetDate = openedBusinessDate;
    const targetScope = scopeKey;

    void closingService
      .getStaffClosingWorkspace(targetDate)
      .then((result) => {
        if (cancelled) return;
        const currentSession = useSessionStore.getState().session;
        if (
          !currentSession ||
          currentSession.user.role !== "staff" ||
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
          scopeKey: targetScope,
          data: result.ok ? result.data : null,
          error: result.ok ? null : result.error.message,
        });

        if (result.ok && initializedScopeRef.current !== targetScope) {
          initializedScopeRef.current = targetScope;
          idempotencyKeyRef.current = createIdempotencyKey();
          lastSignatureRef.current = null;
          setSubmitError(null);
          setSubmitErrorCode(null);
          setReviewSnapshot(null);
          form.reset(createEmptyClosingSubmissionValues());
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sessionUserId, openedBusinessDate, scopeKey, refreshNonce, form]);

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
    Boolean(scopeKey) && fetchState?.scopeKey === scopeKey;
  const data = isCurrentScope ? fetchState?.data ?? null : null;
  const loadError = isCurrentScope ? fetchState?.error ?? null : null;
  const isLoading = Boolean(scopeKey) && !isCurrentScope;

  const parsedCount = React.useMemo(() => {
    const raw = (watchedValues.actualCashInput ?? "").trim();
    if (!raw) return null;
    const res = parseRupeesToPaise(raw, { allowZero: true });
    return res.ok ? res.paise : null;
  }, [watchedValues.actualCashInput]);

  const differencePreviewPaise =
    parsedCount !== null ? parsedCount - expectedCashPaise : null;

  const setActualCashInputWithReset = React.useCallback(
    (nextValue: string) => {
      form.setValue("actualCashInput", nextValue, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      });
      if (form.getValues("physicalCountConfirmed")) {
        form.setValue("physicalCountConfirmed", false, {
          shouldDirty: false,
          shouldValidate: false,
        });
      }
      idempotencyKeyRef.current = createIdempotencyKey();
      lastSignatureRef.current = null;
      setSubmitError(null);
      setSubmitErrorCode(null);
    },
    [form]
  );

  const setRemarksValue = React.useCallback(
    (nextRemarks: string) => {
      form.setValue("remarks", nextRemarks, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      });
      idempotencyKeyRef.current = createIdempotencyKey();
      lastSignatureRef.current = null;
      setSubmitError(null);
      setSubmitErrorCode(null);
    },
    [form]
  );

  const setPhysicalCountConfirmed = React.useCallback(
    (checked: boolean) => {
      form.setValue("physicalCountConfirmed", checked, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setSubmitError(null);
      setSubmitErrorCode(null);
    },
    [form]
  );

  const acknowledgeDateRollover = React.useCallback(() => {
    if (!sessionUserId) return;
    setReviewSnapshot(null);
    setOpenedScope({ userId: sessionUserId, businessDate: liveBusinessDate });
    initializedScopeRef.current = null;
    idempotencyKeyRef.current = createIdempotencyKey();
    lastSignatureRef.current = null;
    setSubmitError(null);
    setSubmitErrorCode(null);
    form.reset(createEmptyClosingSubmissionValues());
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
            )} (IST). Refresh to review the updated date before submitting.`
          );
          return;
        }

        const parsed = parseRupeesToPaise(values.actualCashInput, {
          allowZero: true,
        });
        if (!parsed.ok) {
          form.setError("actualCashInput", { message: parsed.error });
          return;
        }

        const expectedNow = data.sharedCounter.sharedCashBalancePaise;
        const diff = parsed.paise - expectedNow;
        if (diff !== 0 && values.remarks.trim().length === 0) {
          form.setError("remarks", {
            message: "Explain the cash discrepancy in remarks before submitting.",
          });
          return;
        }

        const sig = JSON.stringify({
          actualCashInput: values.actualCashInput.trim(),
          remarks: values.remarks.trim(),
          expectedNow,
        });
        if (lastSignatureRef.current && lastSignatureRef.current !== sig) {
          idempotencyKeyRef.current = createIdempotencyKey();
        }
        lastSignatureRef.current = sig;

        setReviewSnapshot({
          actualCashInput: values.actualCashInput.trim(),
          actualCountedPaise: parsed.paise,
          reviewedExpectedPaise: expectedNow,
          differencePaise: diff,
          remarks: values.remarks.trim(),
          businessDate: data.businessDate,
          submittingUserName: data.user.name,
          isRecountSubmission: data.closingLifecycle === "recount_required",
        });
      })(event);
    },
    [form, data, isSubmitting, hasDateRollover, liveBusinessDate]
  );

  const isReviewSnapshotStale = Boolean(
    reviewSnapshot &&
      data &&
      (reviewSnapshot.reviewedExpectedPaise !==
        data.sharedCounter.sharedCashBalancePaise ||
        (data.closingLifecycle !== "open" &&
          data.closingLifecycle !== "recount_required") ||
        hasDateRollover)
  );

  const dismissStaleReview = React.useCallback(() => {
    setReviewSnapshot(null);
    form.setValue("physicalCountConfirmed", false, {
      shouldDirty: false,
      shouldValidate: false,
    });
    idempotencyKeyRef.current = createIdempotencyKey();
    lastSignatureRef.current = null;
  }, [form]);

  const confirmSubmitClosing = React.useCallback(async () => {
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
      const result = await closingService.submitDailyClosing({
        actualCashInput: reviewSnapshot.actualCashInput,
        remarks: reviewSnapshot.remarks,
        physicalCountConfirmed: true,
        reviewedExpectedPaise: reviewSnapshot.reviewedExpectedPaise,
        openedBusinessDate,
        idempotencyKey: idempotencyKeyRef.current,
      });

      const currentSession = useSessionStore.getState().session;
      if (
        !currentSession ||
        currentSession.user.role !== "staff" ||
        currentSession.user.id !== expectedUserId
      ) {
        setReviewSnapshot(null);
        return;
      }

      if (!result.ok) {
        setSubmitErrorCode(result.error.code);
        setSubmitError(result.error.message);
        if (
          result.error.code === "conflict" ||
          result.error.code === "date_rollover"
        ) {
          setRefreshNonce((n) => n + 1);
        }
        return;
      }

      setReviewSnapshot(null);
      idempotencyKeyRef.current = createIdempotencyKey();
      lastSignatureRef.current = null;
      form.reset(createEmptyClosingSubmissionValues());
      setRefreshNonce((n) => n + 1);

      toast({
        variant: "success",
        title: reviewSnapshot.isRecountSubmission
          ? "Recount submitted for Admin verification"
          : "Daily closing submitted",
        description: `Counted ${formatINR(
          reviewSnapshot.actualCountedPaise
        )} for ${formatBusinessDate(reviewSnapshot.businessDate)}.`,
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
    form,
  ]);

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
    parsedCount,
    expectedCashPaise,
    differencePreviewPaise,
    reviewSnapshot,
    isReviewSnapshotStale,
    setReviewSnapshot,
    dismissStaleReview,
    reload: () => setRefreshNonce((n) => n + 1),
    setActualCashInputWithReset,
    setRemarksValue,
    setPhysicalCountConfirmed,
    acknowledgeDateRollover,
    openConfirmationDialog,
    confirmSubmitClosing,
  };
}
