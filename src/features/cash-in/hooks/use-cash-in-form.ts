"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR, parseRupeesToPaise } from "@/lib/money";
import {
  cashInService,
  staffWorkspaceService,
} from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  toast,
  useSessionStore,
} from "@/stores";
import type {
  AssignedCategorySummary,
  CollectionMode,
  StaffDashboardData,
} from "@/types";
import {
  cashInFormSchema,
  createEmptyCashInValues,
  type CashInFormValues,
} from "@/features/cash-in/schemas/cash-in-schema";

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

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `cashin_${crypto.randomUUID()}`;
  }
  return `cashin_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildSubmissionSignature(values: CashInFormValues): string {
  return JSON.stringify({
    categoryId: values.categoryId.trim(),
    collectionMode: values.collectionMode,
    amountInput: values.amountInput.trim(),
    customerName: values.customerName.trim(),
    consolidatedReference: values.consolidatedReference.trim(),
    salesCountInput: values.salesCountInput.trim(),
    confirmNoOverlap: values.confirmNoOverlap,
    remarks: values.remarks.trim(),
  });
}

export function useCashInForm() {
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

  const openedBusinessDate =
    sessionUserId && openedScope?.userId === sessionUserId
      ? openedScope.businessDate
      : liveBusinessDate;

  const hasDateRollover = Boolean(
    sessionUserId &&
      openedScope?.userId === sessionUserId &&
      openedScope.businessDate !== liveBusinessDate
  );

  const form = useForm<CashInFormValues>({
    resolver: zodResolver(cashInFormSchema),
    defaultValues: createEmptyCashInValues(),
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const watchedValues = useWatch({
    control: form.control,
  });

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
            result.data.assignedCategories.find((c) => c.canCashIn)?.id ?? "";
          initializedUserRef.current = expectedUserId;
          idempotencyKeyRef.current = createIdempotencyKey();
          lastSignatureRef.current = null;
          setSubmitError(null);
          setSubmitErrorCode(null);
          form.reset(createEmptyCashInValues(defaultCategory));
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

  const cashInCategories: AssignedCategorySummary[] = React.useMemo(
    () =>
      (dashboardData?.assignedCategories ?? []).filter(
        (category) => category.canCashIn
      ),
    [dashboardData]
  );

  const supportsAnyConsolidated = React.useMemo(
    () =>
      cashInCategories.some(
        (category) => category.supportsConsolidatedCollection
      ),
    [cashInCategories]
  );

  const selectedCategory = React.useMemo(
    () =>
      cashInCategories.find(
        (category) => category.id === watchedValues.categoryId
      ) ?? cashInCategories[0] ?? null,
    [cashInCategories, watchedValues.categoryId]
  );

  const canUseConsolidatedForCategory = Boolean(
    selectedCategory?.supportsConsolidatedCollection
  );

  const activeCollectionMode: CollectionMode = canUseConsolidatedForCategory
    ? watchedValues.collectionMode ?? "individual"
    : "individual";

  const closingStatus = dashboardData?.operationalStatus.closingStatus ?? "open";
  const isDayBlocked =
    closingStatus === "locked" || closingStatus === "submitted";

  const blockedMessage = React.useMemo(() => {
    if (closingStatus === "locked") {
      return `Daily closing for ${formatBusinessDate(
        openedBusinessDate
      )} is locked. New Cash In entries cannot be saved today.`;
    }
    if (closingStatus === "submitted") {
      return `Daily closing for ${formatBusinessDate(
        openedBusinessDate
      )} has been submitted for Admin verification. New Cash In entries are paused unless returned to open.`;
    }
    return null;
  }, [closingStatus, openedBusinessDate]);

  const parsedAmountPreview = React.useMemo(() => {
    const raw = watchedValues.amountInput?.trim() ?? "";
    if (!raw) return null;
    const parsed = parseRupeesToPaise(raw);
    return parsed.ok ? parsed.paise : null;
  }, [watchedValues.amountInput]);

  const hasUnsavedChanges = React.useMemo(() => {
    const amountFilled = Boolean(watchedValues.amountInput?.trim());
    const customerFilled = Boolean(watchedValues.customerName?.trim());
    const referenceFilled = Boolean(
      watchedValues.consolidatedReference?.trim()
    );
    const countFilled = Boolean(watchedValues.salesCountInput?.trim());
    const remarksFilled = Boolean(watchedValues.remarks?.trim());
    const overlapChecked = Boolean(watchedValues.confirmNoOverlap);
    return (
      amountFilled ||
      customerFilled ||
      referenceFilled ||
      countFilled ||
      remarksFilled ||
      overlapChecked
    );
  }, [watchedValues]);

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
      const nextCat = cashInCategories.find((cat) => cat.id === categoryId);
      form.setValue("categoryId", categoryId, {
        shouldDirty: true,
        shouldValidate: true,
      });
      if (nextCat && !nextCat.supportsConsolidatedCollection) {
        form.setValue("collectionMode", "individual", {
          shouldDirty: true,
          shouldValidate: true,
        });
      }
      setSubmitError(null);
      setSubmitErrorCode(null);
    },
    [cashInCategories, form]
  );

  const handleModeChange = React.useCallback(
    (nextMode: CollectionMode) => {
      if (nextMode === "consolidated" && !canUseConsolidatedForCategory) {
        return;
      }
      form.setValue("collectionMode", nextMode, {
        shouldDirty: true,
        shouldValidate: false,
      });
      form.clearErrors([
        "customerName",
        "consolidatedReference",
        "salesCountInput",
        "confirmNoOverlap",
      ]);
      setSubmitError(null);
      setSubmitErrorCode(null);
    },
    [canUseConsolidatedForCategory, form]
  );

  const handleCancelNavigation = React.useCallback(() => {
    if (isSubmitting) return;
    if (hasUnsavedChanges) {
      setLeaveConfirmOpen(true);
      return;
    }
    router.push("/staff");
  }, [hasUnsavedChanges, isSubmitting, router]);

  const clearSubmitError = React.useCallback(() => {
    setSubmitError(null);
    setSubmitErrorCode(null);
  }, []);

  const confirmLeavePage = React.useCallback(() => {
    setLeaveConfirmOpen(false);
    idempotencyKeyRef.current = createIdempotencyKey();
    lastSignatureRef.current = null;
    setSubmitError(null);
    setSubmitErrorCode(null);
    form.reset(createEmptyCashInValues(cashInCategories[0]?.id ?? ""));
    router.push("/staff");
  }, [cashInCategories, form, router]);

  const submitForm = React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void form.handleSubmit(async (values) => {
        if (inFlightRef.current || isSubmitting) return;
        if (isDayBlocked) {
          setSubmitError(
            blockedMessage ?? "New Cash In entries are unavailable right now."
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

        const effectiveMode: CollectionMode = canUseConsolidatedForCategory
          ? values.collectionMode
          : "individual";

        const normalizedValues: CashInFormValues = {
          ...values,
          collectionMode: effectiveMode,
        };
        const currentSignature = buildSubmissionSignature(normalizedValues);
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
          const result = await cashInService.createCashIn({
            categoryId: normalizedValues.categoryId,
            collectionMode: effectiveMode,
            amountInput: normalizedValues.amountInput,
            customerName:
              effectiveMode === "individual"
                ? normalizedValues.customerName
                : undefined,
            consolidatedReference:
              effectiveMode === "consolidated"
                ? normalizedValues.consolidatedReference
                : undefined,
            salesCountInput:
              effectiveMode === "consolidated"
                ? normalizedValues.salesCountInput
                : undefined,
            confirmNoOverlap:
              effectiveMode === "consolidated"
                ? normalizedValues.confirmNoOverlap
                : undefined,
            remarks: normalizedValues.remarks,
            openedBusinessDate,
            idempotencyKey: idempotencyKeyRef.current,
          });

          if (!result.ok) {
            setSubmitError(result.error.message);
            setSubmitErrorCode(result.error.code);

            if (result.error.code === "duplicate_reference") {
              form.setError("consolidatedReference", {
                type: "manual",
                message: result.error.message,
              });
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

          idempotencyKeyRef.current = createIdempotencyKey();
          lastSignatureRef.current = null;
          form.reset(
            createEmptyCashInValues(
              cashInCategories[0]?.id ?? normalizedValues.categoryId
            )
          );
          toast({
            variant: "success",
            title: `Cash In recorded (${result.data.transaction.referenceCode})`,
            description: `${result.data.transaction.categoryName} · ${formatINR(
              result.data.transaction.amountPaise
            )}`,
          });
          router.push("/staff");
        } finally {
          inFlightRef.current = false;
          setIsSubmitting(false);
        }
      })(event);
    },
    [
      blockedMessage,
      canUseConsolidatedForCategory,
      cashInCategories,
      form,
      hasDateRollover,
      isDayBlocked,
      isSubmitting,
      liveBusinessDate,
      openedBusinessDate,
      router,
    ]
  );

  return {
    form,
    isLoading: Boolean(sessionUserId) && !isContextReady,
    loadError,
    reloadContext,
    dashboardData,
    cashInCategories,
    selectedCategory,
    supportsAnyConsolidated,
    canUseConsolidatedForCategory,
    activeCollectionMode,
    openedBusinessDate,
    liveBusinessDate,
    hasDateRollover,
    acknowledgeDateRollover,
    closingStatus,
    isDayBlocked,
    blockedMessage,
    parsedAmountPreview,
    hasUnsavedChanges,
    isSubmitting,
    submitError,
    submitErrorCode,
    clearSubmitError,
    leaveConfirmOpen,
    setLeaveConfirmOpen,
    handleSelectCategory,
    handleModeChange,
    handleCancelNavigation,
    confirmLeavePage,
    submitForm,
  };
}
