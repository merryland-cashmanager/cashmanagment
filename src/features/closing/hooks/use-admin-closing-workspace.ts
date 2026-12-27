"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR, parseRupeesToPaise } from "@/lib/money";
import { formatPaiseAsEditableRupees } from "@/features/handover/hooks/use-handover";
import { closingService } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  toast,
  useSessionStore,
} from "@/stores";
import type { AdminClosingWorkspaceData, MoneyAmount } from "@/types";
import {
  buildAdminVerificationSchema,
  buildClosingSubmissionSchema,
  createEmptyAdminVerificationValues,
  createEmptyClosingSubmissionValues,
  recountRequestSchema,
  type AdminVerificationFormValues,
  type ClosingSubmissionFormValues,
  type RecountRequestFormValues,
} from "@/features/closing/schemas/closing-schema";

interface WorkspaceFetchState {
  scopeKey: string;
  data: AdminClosingWorkspaceData | null;
  error: string | null;
}

export interface AdminLockReviewSnapshot {
  businessDate: string;
  expectedBeforeAdjustmentPaise: MoneyAmount;
  submittedCountPaise: MoneyAmount | null;
  verifiedCashInput: string;
  verifiedCountPaise: MoneyAmount;
  adjustmentPaise: MoneyAmount;
  verifiedDiffersReason: string;
  adjustmentReason: string;
  reviewedRevisionNumber: number;
  nextCarryForwardDate: string;
  adminName: string;
}

function createKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function useAdminClosingWorkspace() {
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "admin" ? state.session.user.id : null
  );
  const liveBusinessDate = useIstBusinessDate();

  const [selectedDateOverride, setSelectedDateOverride] = React.useState<
    string | null
  >(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [fetchState, setFetchState] =
    React.useState<WorkspaceFetchState | null>(null);

  const [actionError, setActionError] = React.useState<string | null>(null);
  const [isMutating, setIsMutating] = React.useState(false);

  // Recount dialog state
  const [recountOpen, setRecountOpen] = React.useState(false);
  // Final Lock confirmation dialog state
  const [lockReview, setLockReview] =
    React.useState<AdminLockReviewSnapshot | null>(null);
  // Admin-initiated submission confirmation state (when status === open)
  const [adminSubmitReview, setAdminSubmitReview] = React.useState<{
    actualCashInput: string;
    actualCountedPaise: MoneyAmount;
    expectedPaise: MoneyAmount;
    differencePaise: MoneyAmount;
    remarks: string;
  } | null>(null);

  const inFlightRef = React.useRef(false);
  const submitKeyRef = React.useRef<string>(createKey("adm_sub"));
  const recountKeyRef = React.useRef<string>(createKey("adm_rec"));
  const lockKeyRef = React.useRef<string>(createKey("adm_lock"));
  const initializedRecordKeyRef = React.useRef<string | null>(null);

  const activeTargetDate = selectedDateOverride ?? liveBusinessDate;
  const scopeKey = sessionUserId ? `${sessionUserId}:${activeTargetDate}` : "";

  const currentData =
    scopeKey && fetchState?.scopeKey === scopeKey ? fetchState.data : null;
  const selectedRecord = currentData?.selectedRecord ?? null;
  const expectedPaise =
    selectedRecord?.counterSnapshot.sharedCashBalancePaise ?? 0;
  const submittedCountPaise =
    selectedRecord?.closing.actualCountedPaise ?? null;

  const verifyFormResolver = React.useMemo(
    () =>
      zodResolver(
        buildAdminVerificationSchema({
          expectedBeforeAdjustmentPaise: expectedPaise,
          submittedCountPaise,
        })
      ),
    [expectedPaise, submittedCountPaise]
  );

  const verifyForm = useForm<AdminVerificationFormValues>({
    resolver: verifyFormResolver,
    defaultValues: createEmptyAdminVerificationValues(),
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const adminSubmitResolver = React.useMemo(
    () => zodResolver(buildClosingSubmissionSchema(expectedPaise)),
    [expectedPaise]
  );

  const adminSubmitForm = useForm<ClosingSubmissionFormValues>({
    resolver: adminSubmitResolver,
    defaultValues: createEmptyClosingSubmissionValues(),
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const recountForm = useForm<RecountRequestFormValues>({
    resolver: zodResolver(recountRequestSchema),
    defaultValues: { reason: "" },
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const watchedVerify = useWatch({ control: verifyForm.control });
  const watchedAdminSubmit = useWatch({ control: adminSubmitForm.control });

  React.useEffect(() => {
    if (!sessionUserId || !scopeKey) {
      initializedRecordKeyRef.current = null;
      return;
    }
    let cancelled = false;
    const expectedUserId = sessionUserId;
    const targetScope = scopeKey;
    const requestedDate = selectedDateOverride ?? undefined;

    void closingService
      .getAdminClosingWorkspace(requestedDate)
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

        setFetchState({
          scopeKey: targetScope,
          data: result.ok ? result.data : null,
          error: result.ok ? null : result.error.message,
        });

        if (result.ok) {
          const rec = result.data.selectedRecord;
          const recKey = `${expectedUserId}:${rec.closing.businessDate}:v${rec.closing.version}:${rec.lifecycle}`;
          if (initializedRecordKeyRef.current !== recKey) {
            initializedRecordKeyRef.current = recKey;
            submitKeyRef.current = createKey("adm_sub");
            recountKeyRef.current = createKey("adm_rec");
            lockKeyRef.current = createKey("adm_lock");
            setActionError(null);
            setLockReview(null);
            setAdminSubmitReview(null);
            setRecountOpen(false);

            const prefillSubmitted =
              typeof rec.closing.actualCountedPaise === "number"
                ? formatPaiseAsEditableRupees(rec.closing.actualCountedPaise) || "0"
                : "";
            verifyForm.reset(createEmptyAdminVerificationValues(prefillSubmitted));
            adminSubmitForm.reset(createEmptyClosingSubmissionValues());
            recountForm.reset({ reason: "" });
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    sessionUserId,
    scopeKey,
    selectedDateOverride,
    refreshNonce,
    verifyForm,
    adminSubmitForm,
    recountForm,
  ]);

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

  const parsedVerifiedPaise = React.useMemo(() => {
    const raw = (watchedVerify.verifiedCashInput ?? "").trim();
    if (!raw) return null;
    const res = parseRupeesToPaise(raw, { allowZero: true });
    return res.ok ? res.paise : null;
  }, [watchedVerify.verifiedCashInput]);

  const verifyAdjustmentPreviewPaise =
    parsedVerifiedPaise !== null ? parsedVerifiedPaise - expectedPaise : null;
  const verifyDiffersFromSubmitted =
    parsedVerifiedPaise !== null &&
    submittedCountPaise !== null &&
    parsedVerifiedPaise !== submittedCountPaise;

  const parsedAdminSubmitPaise = React.useMemo(() => {
    const raw = (watchedAdminSubmit.actualCashInput ?? "").trim();
    if (!raw) return null;
    const res = parseRupeesToPaise(raw, { allowZero: true });
    return res.ok ? res.paise : null;
  }, [watchedAdminSubmit.actualCashInput]);

  const setVerifiedCashInputWithReset = React.useCallback(
    (nextValue: string) => {
      verifyForm.setValue("verifiedCashInput", nextValue, {
        shouldDirty: true,
        shouldValidate: verifyForm.formState.isSubmitted,
      });
      if (verifyForm.getValues("physicalCashVerified")) {
        verifyForm.setValue("physicalCashVerified", false, {
          shouldDirty: false,
          shouldValidate: false,
        });
      }
      lockKeyRef.current = createKey("adm_lock");
      setActionError(null);
    },
    [verifyForm]
  );

  const setAdminSubmitCashWithReset = React.useCallback(
    (nextValue: string) => {
      adminSubmitForm.setValue("actualCashInput", nextValue, {
        shouldDirty: true,
        shouldValidate: adminSubmitForm.formState.isSubmitted,
      });
      if (adminSubmitForm.getValues("physicalCountConfirmed")) {
        adminSubmitForm.setValue("physicalCountConfirmed", false, {
          shouldDirty: false,
          shouldValidate: false,
        });
      }
      submitKeyRef.current = createKey("adm_sub");
      setActionError(null);
    },
    [adminSubmitForm]
  );

  const selectBusinessDate = React.useCallback((dateStr: string) => {
    setActionError(null);
    setLockReview(null);
    setAdminSubmitReview(null);
    setRecountOpen(false);
    setSelectedDateOverride(dateStr);
  }, []);

  const submitRecountRequest = React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void recountForm.handleSubmit(async (values) => {
        if (!data || inFlightRef.current) return;
        const expectedUserId = sessionUserId;
        if (!expectedUserId) return;

        inFlightRef.current = true;
        setIsMutating(true);
        setActionError(null);

        try {
          const rec = data.selectedRecord;
          const result = await closingService.requestClosingRecount({
            businessDate: rec.closing.businessDate,
            reason: values.reason.trim(),
            expectedRevisionNumber: rec.closing.currentRevisionNumber ?? 1,
            idempotencyKey: recountKeyRef.current,
          });

          const currentSession = useSessionStore.getState().session;
          if (
            !currentSession ||
            currentSession.user.role !== "admin" ||
            currentSession.user.id !== expectedUserId
          ) {
            return;
          }

          if (!result.ok) {
            setActionError(result.error.message);
            return;
          }

          setRecountOpen(false);
          recountKeyRef.current = createKey("adm_rec");
          recountForm.reset({ reason: "" });
          setRefreshNonce((n) => n + 1);

          toast({
            variant: "warning",
            title: "Recount requested",
            description: `Staff must re-count cash for ${formatBusinessDate(
              rec.closing.businessDate
            )} before verification can proceed.`,
          });
        } finally {
          inFlightRef.current = false;
          setIsMutating(false);
        }
      })(event);
    },
    [data, recountForm, sessionUserId]
  );

  const openLockConfirmation = React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void verifyForm.handleSubmit((values) => {
        if (!data || isMutating) return;
        setActionError(null);

        const rec = data.selectedRecord;
        if (!rec.canFinalizeChronologically) {
          setActionError(
            `Finalize earlier unresolved date(s) first: ${rec.blockingEarlierDates
              .map((d) => formatBusinessDate(d))
              .join(", ")}.`
          );
          return;
        }
        if (rec.negativeExpectedBalance) {
          setActionError(
            "Expected shared balance is negative. Admin review is required before locking."
          );
          return;
        }

        const parsed = parseRupeesToPaise(values.verifiedCashInput, {
          allowZero: true,
        });
        if (!parsed.ok) {
          verifyForm.setError("verifiedCashInput", { message: parsed.error });
          return;
        }

        const expectedNow = rec.counterSnapshot.sharedCashBalancePaise;
        setLockReview({
          businessDate: rec.closing.businessDate,
          expectedBeforeAdjustmentPaise: expectedNow,
          submittedCountPaise: rec.closing.actualCountedPaise,
          verifiedCashInput: values.verifiedCashInput.trim(),
          verifiedCountPaise: parsed.paise,
          adjustmentPaise: parsed.paise - expectedNow,
          verifiedDiffersReason: values.verifiedDiffersReason.trim(),
          adjustmentReason: values.adjustmentReason.trim(),
          reviewedRevisionNumber: rec.closing.currentRevisionNumber ?? 1,
          nextCarryForwardDate: rec.nextCarryForwardDate,
          adminName: data.adminUser.name,
        });
      })(event);
    },
    [verifyForm, data, isMutating]
  );

  const confirmAndLockClosing = React.useCallback(async () => {
    if (!lockReview || inFlightRef.current) return;
    const expectedUserId = sessionUserId;
    if (!expectedUserId) return;

    inFlightRef.current = true;
    setIsMutating(true);
    setActionError(null);

    try {
      const result = await closingService.verifyAndLockClosing({
        businessDate: lockReview.businessDate,
        verifiedCashInput: lockReview.verifiedCashInput,
        verifiedDiffersReason: lockReview.verifiedDiffersReason,
        adjustmentReason: lockReview.adjustmentReason,
        physicalCashVerified: true,
        reviewedExpectedPaise: lockReview.expectedBeforeAdjustmentPaise,
        reviewedRevisionNumber: lockReview.reviewedRevisionNumber,
        idempotencyKey: lockKeyRef.current,
      });

      const currentSession = useSessionStore.getState().session;
      if (
        !currentSession ||
        currentSession.user.role !== "admin" ||
        currentSession.user.id !== expectedUserId
      ) {
        setLockReview(null);
        return;
      }

      if (!result.ok) {
        setActionError(result.error.message);
        if (result.error.code === "conflict") {
          setRefreshNonce((n) => n + 1);
        }
        return;
      }

      setLockReview(null);
      lockKeyRef.current = createKey("adm_lock");
      setRefreshNonce((n) => n + 1);

      toast({
        variant: "success",
        title: `Business day locked (${formatBusinessDate(
          lockReview.businessDate
        )})`,
        description: `Verified closing balance ${formatINR(
          lockReview.verifiedCountPaise
        )} carried forward.`,
      });
    } finally {
      inFlightRef.current = false;
      setIsMutating(false);
    }
  }, [lockReview, sessionUserId]);

  const openAdminInitiatedConfirmation = React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void adminSubmitForm.handleSubmit((values) => {
        if (!data || isMutating) return;
        const parsed = parseRupeesToPaise(values.actualCashInput, {
          allowZero: true,
        });
        if (!parsed.ok) return;
        const exp = data.selectedRecord.counterSnapshot.sharedCashBalancePaise;
        setAdminSubmitReview({
          actualCashInput: values.actualCashInput.trim(),
          actualCountedPaise: parsed.paise,
          expectedPaise: exp,
          differencePaise: parsed.paise - exp,
          remarks: values.remarks.trim(),
        });
      })(event);
    },
    [adminSubmitForm, data, isMutating]
  );

  const confirmAdminInitiatedSubmit = React.useCallback(async () => {
    if (!adminSubmitReview || !data || inFlightRef.current) return;
    const expectedUserId = sessionUserId;
    if (!expectedUserId) return;

    inFlightRef.current = true;
    setIsMutating(true);
    setActionError(null);

    try {
      const targetDate = data.selectedRecord.closing.businessDate;
      const res = await closingService.submitDailyClosing({
        targetBusinessDate: targetDate,
        actualCashInput: adminSubmitReview.actualCashInput,
        remarks: adminSubmitReview.remarks,
        physicalCountConfirmed: true,
        reviewedExpectedPaise: adminSubmitReview.expectedPaise,
        openedBusinessDate: data.currentBusinessDate,
        idempotencyKey: submitKeyRef.current,
      });

      const currentSession = useSessionStore.getState().session;
      if (
        !currentSession ||
        currentSession.user.role !== "admin" ||
        currentSession.user.id !== expectedUserId
      ) {
        setAdminSubmitReview(null);
        return;
      }

      if (!res.ok) {
        setActionError(res.error.message);
        return;
      }

      setAdminSubmitReview(null);
      submitKeyRef.current = createKey("adm_sub");
      adminSubmitForm.reset(createEmptyClosingSubmissionValues());
      setRefreshNonce((n) => n + 1);

      toast({
        variant: "success",
        title: `Closing count recorded (${formatBusinessDate(targetDate)})`,
        description: "Review and lock the business day below when verified.",
      });
    } finally {
      inFlightRef.current = false;
      setIsMutating(false);
    }
  }, [adminSubmitReview, data, sessionUserId, adminSubmitForm]);

  return {
    data,
    liveBusinessDate,
    isLoading,
    loadError,
    isMutating,
    actionError,
    verifyForm,
    watchedVerify,
    parsedVerifiedPaise,
    verifyAdjustmentPreviewPaise,
    verifyDiffersFromSubmitted,
    adminSubmitForm,
    watchedAdminSubmit,
    parsedAdminSubmitPaise,
    recountForm,
    recountOpen,
    setRecountOpen,
    lockReview,
    setLockReview,
    adminSubmitReview,
    setAdminSubmitReview,
    reload: () => setRefreshNonce((n) => n + 1),
    selectBusinessDate,
    setVerifiedCashInputWithReset,
    setAdminSubmitCashWithReset,
    submitRecountRequest,
    openLockConfirmation,
    confirmAndLockClosing,
    openAdminInitiatedConfirmation,
    confirmAdminInitiatedSubmit,
  };
}
