"use client";

import * as React from "react";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import {
  applyDetailLevelToSections,
  buildDefaultReportConfiguration,
  getReportPresetById,
  resolveSectionsForPresetAndDetailLevel,
} from "@/lib/reports";
import { reportService } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  toast,
  useSessionStore,
} from "@/stores";
import type {
  HistoryDatePreset,
  ReportBuilderOptions,
  ReportConfiguration,
  ReportData,
  ReportDetailLevel,
  ReportSectionId,
  ReportTransactionTypeFilter,
  ReportType,
} from "@/types";

export interface PreviewState {
  scopeKey: string;
  report: ReportData;
  isEmptyActivity: boolean;
  configKey: string;
}

export interface PdfDownloadState {
  scopeKey: string;
  status: "idle" | "generating" | "success" | "error";
  fileName: string | null;
  message: string | null;
}

const IDLE_PDF_STATE: PdfDownloadState = {
  scopeKey: "",
  status: "idle",
  fileName: null,
  message: null,
};

export function useAdminReports() {
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "admin" ? state.session.user.id : null
  );
  const istBusinessDate = useIstBusinessDate();
  const login = useSessionStore(state => state.session?.signedInAt);
  const scopeKey = sessionUserId ? `${sessionUserId}:${login}:${istBusinessDate}` : "";

  const [reloadTick, setReloadTick] = React.useState(0);
  const [optionsState, setOptionsState] = React.useState<{
    scopeKey: string;
    options: ReportBuilderOptions | null;
    error: string | null;
  } | null>(null);

  const [configuration, setConfiguration] = React.useState<ReportConfiguration>(
    () => buildDefaultReportConfiguration("complete_financial")
  );
  const [filterNotice, setFilterNotice] = React.useState<string | null>(null);

  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [previewErrorState, setPreviewErrorState] = React.useState<{
    scopeKey: string;
    message: string;
  } | null>(null);
  const [previewState, setPreviewState] = React.useState<PreviewState | null>(
    null
  );

  const [pdfState, setPdfState] =
    React.useState<PdfDownloadState>(IDLE_PDF_STATE);

  const optionsSeqRef = React.useRef(0);
  const previewSeqRef = React.useRef(0);
  const pdfInFlightRef = React.useRef(false);

  const reloadOptions = React.useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    if (!sessionUserId) return;
    let cancelled = false;
    const seq = ++optionsSeqRef.current;
    const expectedUserId = sessionUserId;
    const targetScope = scopeKey;

    void reportService.getReportBuilderOptions().then((res) => {
      if (cancelled || seq !== optionsSeqRef.current) return;
      if (useSessionStore.getState().session?.user.id !== expectedUserId) return;

      if (!res.ok) {
        setOptionsState({
          scopeKey: targetScope,
          options: null,
          error: res.error.message,
        });
        return;
      }

      setOptionsState({
        scopeKey: targetScope,
        options: res.data,
        error: null,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [sessionUserId, scopeKey, reloadTick]);

  React.useEffect(() => {
    function handleLedgerUpdate() {
      reloadOptions();
    }
    function handleStorage(e: StorageEvent) {
      if (e.key === DEMO_LEDGER_STORAGE_KEY || e.key === null) {
        reloadOptions();
      }
    }
    window.addEventListener(DEMO_LEDGER_EVENT, handleLedgerUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(DEMO_LEDGER_EVENT, handleLedgerUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, [reloadOptions]);

  const scopedOptionsState =
    scopeKey && optionsState?.scopeKey === scopeKey ? optionsState : null;
  const options = scopedOptionsState?.options ?? null;
  const optionsError = scopedOptionsState?.error ?? null;
  const optionsLoading = Boolean(scopeKey) && !scopedOptionsState;

  const activePreviewState =
    scopeKey && previewState?.scopeKey === scopeKey ? previewState : null;
  const previewError =
    scopeKey && previewErrorState?.scopeKey === scopeKey
      ? previewErrorState.message
      : null;
  const activePdfState =
    scopeKey && pdfState.scopeKey === scopeKey ? pdfState : IDLE_PDF_STATE;

  const currentConfigKey = React.useMemo(
    () => JSON.stringify(configuration),
    [configuration]
  );

  const exportable = React.useRef<ReportData | null>(null);
  React.useLayoutEffect(() => {
    exportable.current = activePreviewState?.configKey === currentConfigKey ? activePreviewState.report : null;
    return () => { exportable.current = null; };
  }, [activePreviewState, currentConfigKey]);

  const isConfigStale = Boolean(
    activePreviewState && activePreviewState.configKey !== currentConfigKey
  );
  const isLedgerStale = Boolean(
    activePreviewState &&
      options &&
      (activePreviewState.report.snapshotRevisionId !==
        options.currentLedgerRevisionId ||
        activePreviewState.report.currentBusinessDate !== istBusinessDate)
  );
  const isPreviewStale = isConfigStale || isLedgerStale;

  const staleReason = React.useMemo(() => {
    if (!activePreviewState) return null;
    if (
      isLedgerStale &&
      activePreviewState.report.currentBusinessDate !== istBusinessDate
    ) {
      return "The IST business date changed since this preview was generated. Regenerate to refresh date ranges and ledger state.";
    }
    if (isLedgerStale) {
      return "Ledger transactions or closing records were updated after this preview was generated. Regenerate to sync before downloading.";
    }
    if (isConfigStale) {
      return "Report configuration changed since this preview was generated. Click Generate Preview to update the report and enable PDF download.";
    }
    return null;
  }, [activePreviewState, isLedgerStale, isConfigStale, istBusinessDate]);

  const selectPreset = React.useCallback((reportType: ReportType) => {
    const preset = getReportPresetById(reportType);
    setPreviewErrorState(null);
    setPdfState(IDLE_PDF_STATE);

    setConfiguration((prev) => {
      const nextType = preset.defaultTransactionType;
      let nextDept = prev.filters.departmentId;
      let nextCat = prev.filters.categoryId;
      const nextActor = prev.filters.actorUserId;
      let notice: string | null = null;

      if (
        (nextType === "handover" || nextType === "adjustment") &&
        (nextDept !== "all" || nextCat !== "all")
      ) {
        nextDept = "all";
        nextCat = "all";
        notice =
          "Department and Category filters were cleared because Cash Handover is a shared-counter operation.";
      }
      setFilterNotice(notice);

      return {
        ...prev,
        reportType,
        detailLevel: preset.defaultDetailLevel,
        filters: {
          departmentId: nextDept,
          categoryId: nextCat,
          actorUserId: nextActor,
          transactionType: nextType,
        },
        selectedSections: resolveSectionsForPresetAndDetailLevel(
          reportType,
          preset.defaultDetailLevel
        ),
      };
    });
  }, []);

  const setDatePreset = React.useCallback((preset: HistoryDatePreset) => {
    setPreviewErrorState(null);
    setPdfState(IDLE_PDF_STATE);
    setConfiguration((prev) => ({
      ...prev,
      dateRange: {
        preset,
        fromDate: preset === "custom" ? prev.dateRange.fromDate ?? "" : "",
        toDate: preset === "custom" ? prev.dateRange.toDate ?? "" : "",
      },
    }));
  }, []);

  const setCustomDates = React.useCallback(
    (fromDate: string, toDate: string) => {
      setPreviewErrorState(null);
      setPdfState(IDLE_PDF_STATE);
      setConfiguration((prev) => ({
        ...prev,
        dateRange: {
          preset: "custom",
          fromDate,
          toDate,
        },
      }));
    },
    []
  );

  const setDetailLevel = React.useCallback((detailLevel: ReportDetailLevel) => {
    setPreviewErrorState(null);
    setPdfState(IDLE_PDF_STATE);
    setConfiguration((prev) => ({
      ...prev,
      detailLevel,
      selectedSections: applyDetailLevelToSections({
        reportType: prev.reportType,
        nextDetailLevel: detailLevel,
        currentSections: prev.selectedSections,
      }),
    }));
  }, []);

  const setDepartmentFilter = React.useCallback(
    (departmentId: string) => {
      setPreviewErrorState(null);
      setPdfState(IDLE_PDF_STATE);
      setConfiguration((prev) => {
        const resets: string[] = [];
        let nextCategoryId = prev.filters.categoryId;
        let nextActorId = prev.filters.actorUserId;
        let nextTxType = prev.filters.transactionType;

        if (departmentId !== "all") {
          if (nextCategoryId !== "all") {
            const cat = options?.categories.find((c) => c.id === nextCategoryId);
            if (cat && cat.departmentId !== departmentId) {
              nextCategoryId = "all";
              resets.push("Category");
            }
          }
          if (nextActorId !== "all") {
            const staff = options?.staffMembers.find(
              (s) => s.id === nextActorId
            );
            if (
              staff &&
              staff.departmentId &&
              staff.departmentId !== departmentId &&
              !staff.historicalDepartmentIds?.includes(departmentId)
            ) {
              nextActorId = "all";
              resets.push("Staff");
            }
          }
          if (nextTxType === "handover" || nextTxType === "adjustment") {
            nextTxType = "all";
            resets.push("Transaction Type");
          }
        }

        setFilterNotice(
          resets.length > 0
            ? `${resets.join(" and ")} filter reset because it is incompatible with the selected department.`
            : null
        );

        return {
          ...prev,
          filters: {
            ...prev.filters,
            departmentId,
            categoryId: nextCategoryId,
            actorUserId: nextActorId,
            transactionType: nextTxType,
          },
        };
      });
    },
    [options]
  );

  const setCategoryFilter = React.useCallback((categoryId: string) => {
    setPreviewErrorState(null);
    setFilterNotice(null);
    setPdfState(IDLE_PDF_STATE);
    setConfiguration((prev) => {
      let nextTxType = prev.filters.transactionType;
      if (
        categoryId !== "all" &&
        (nextTxType === "handover" || nextTxType === "adjustment")
      ) {
        nextTxType = "all";
        setFilterNotice(
          "Transaction Type reset to All Types because Handover and Adjustments do not use department categories."
        );
      }
      return {
        ...prev,
        filters: {
          ...prev.filters,
          categoryId,
          transactionType: nextTxType,
        },
      };
    });
  }, []);

  const setStaffFilter = React.useCallback((actorUserId: string) => {
    setPreviewErrorState(null);
    setFilterNotice(null);
    setPdfState(IDLE_PDF_STATE);
    setConfiguration((prev) => ({
      ...prev,
      filters: {
        ...prev.filters,
        actorUserId,
      },
    }));
  }, []);

  const setTransactionTypeFilter = React.useCallback(
    (transactionType: ReportTransactionTypeFilter) => {
      setPreviewErrorState(null);
      setPdfState(IDLE_PDF_STATE);
      setConfiguration((prev) => {
        let nextDept = prev.filters.departmentId;
        let nextCat = prev.filters.categoryId;
        if (
          (transactionType === "handover" ||
            transactionType === "adjustment") &&
          (nextDept !== "all" || nextCat !== "all")
        ) {
          nextDept = "all";
          nextCat = "all";
          setFilterNotice(
            "Department and Category filters were cleared because Handover and Signed Adjustments apply to the shared counter."
          );
        } else {
          setFilterNotice(null);
        }
        return {
          ...prev,
          filters: {
            ...prev.filters,
            departmentId: nextDept,
            categoryId: nextCat,
            transactionType,
          },
        };
      });
    },
    []
  );

  const clearFilters = React.useCallback(() => {
    setPreviewErrorState(null);
    setFilterNotice(null);
    setPdfState(IDLE_PDF_STATE);
    setConfiguration((prev) => ({
      ...prev,
      filters: {
        departmentId: "all",
        categoryId: "all",
        actorUserId: "all",
        transactionType: "all",
      },
    }));
  }, []);

  const toggleSection = React.useCallback((sectionId: ReportSectionId) => {
    setPreviewErrorState(null);
    setPdfState(IDLE_PDF_STATE);
    setConfiguration((prev) => {
      const exists = prev.selectedSections.includes(sectionId);
      const nextSections = exists
        ? prev.selectedSections.filter((s) => s !== sectionId)
        : [...prev.selectedSections, sectionId];
      return {
        ...prev,
        selectedSections: nextSections,
      };
    });
  }, []);

  const setSelectedSections = React.useCallback(
    (sections: readonly ReportSectionId[]) => {
      setPreviewErrorState(null);
      setPdfState(IDLE_PDF_STATE);
      setConfiguration((prev) => ({
        ...prev,
        selectedSections: [...sections],
      }));
    },
    []
  );

  const resetConfiguration = React.useCallback(() => {
    setPreviewErrorState(null);
    setFilterNotice(null);
    setPreviewState(null);
    setPdfState(IDLE_PDF_STATE);
    setConfiguration(buildDefaultReportConfiguration("complete_financial"));
  }, []);

  const generatePreview = React.useCallback(async () => {
    if (!sessionUserId || !scopeKey) return;
    const seq = ++previewSeqRef.current;
    const expectedUserId = sessionUserId;
    const targetScope = scopeKey;
    const configSnapshot: ReportConfiguration = {
      ...configuration,
      dateRange: { ...configuration.dateRange },
      filters: { ...configuration.filters },
      selectedSections: [...configuration.selectedSections],
    };
    const configKey = JSON.stringify(configSnapshot);

    setPreviewLoading(true);
    setPreviewErrorState(null);
    setPdfState(IDLE_PDF_STATE);

    const res = await reportService.getReportPreviewData(configSnapshot);
    if (seq !== previewSeqRef.current) return;
    if (useSessionStore.getState().session?.user.id !== expectedUserId) return;

    setPreviewLoading(false);
    if (!res.ok) {
      setPreviewErrorState({ scopeKey: targetScope, message: res.error.message });
      return;
    }

    setPreviewState({
      scopeKey: targetScope,
      report: res.data.report,
      isEmptyActivity: res.data.isEmptyActivity,
      configKey,
    });
    setOptionsState((prev) =>
      prev && prev.scopeKey === targetScope && prev.options
        ? {
            ...prev,
            options: {
              ...prev.options,
              currentLedgerRevisionId: res.data.report.snapshotRevisionId,
            },
          }
        : prev
    );
  }, [sessionUserId, scopeKey, configuration]);

  const downloadPdf = React.useCallback(async () => {
    if (
      !activePreviewState ||
      isPreviewStale ||
      pdfInFlightRef.current ||
      !sessionUserId ||
      !scopeKey
    ) {
      return;
    }
    pdfInFlightRef.current = true;
    const expectedUserId = sessionUserId;
    const targetScope = scopeKey;
    const targetReport = activePreviewState.report;

    setPdfState({
      scopeKey: targetScope,
      status: "generating",
      fileName: targetReport.suggestedFileName,
      message: "Preparing A4 PDF document...",
    });

    try {
      const authCheck =
        await reportService.verifyPdfDownloadAuthorization(targetReport);
      if (useSessionStore.getState().session?.user.id !== expectedUserId) {
        setPdfState(IDLE_PDF_STATE);
        return;
      }
      if (!authCheck.ok) {
        setPdfState({
          scopeKey: targetScope,
          status: "error",
          fileName: targetReport.suggestedFileName,
          message: authCheck.error.message,
        });
        toast({
          title: "PDF export blocked",
          description: authCheck.error.message,
          variant: "destructive",
        });
        return;
      }

      const { generateReportPdfBlob, triggerBrowserPdfDownload } = await import(
        "../pdf/generate-report-pdf"
      );
      const blob = await generateReportPdfBlob(targetReport);

      if (useSessionStore.getState().session?.user.id !== expectedUserId) {
        setPdfState(IDLE_PDF_STATE);
        return;
      }

      // Yield after CPU-heavy layout so Chrome can deliver pending storage and session changes.
      await new Promise<void>(resolve => window.setTimeout(resolve, 0));
      const finalCheck = await reportService.verifyPdfDownloadAuthorization(targetReport);
      if (!finalCheck.ok) throw new Error(finalCheck.error.message);
      if (exportable.current !== targetReport) {
        throw new Error("Report selection changed. Generate a fresh preview.");
      }
      triggerBrowserPdfDownload(blob, targetReport.suggestedFileName);
      setPdfState({
        scopeKey: targetScope,
        status: "success",
        fileName: targetReport.suggestedFileName,
        message: `Download initiated: ${targetReport.suggestedFileName}`,
      });
      toast({
        title: "PDF report ready",
        description: `Download initiated for ${targetReport.suggestedFileName}.`,
        variant: "success",
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to generate PDF document. Try narrowing the date range or retrying.";
      setPdfState({
        scopeKey: targetScope,
        status: "error",
        fileName: targetReport.suggestedFileName,
        message,
      });
      toast({
        title: "PDF generation failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      pdfInFlightRef.current = false;
    }
  }, [activePreviewState, isPreviewStale, sessionUserId, scopeKey]);

  const availableCategories = React.useMemo(() => {
    const allCats = options?.categories ?? [];
    if (configuration.filters.departmentId === "all") return allCats;
    return allCats.filter(
      (c) => c.departmentId === configuration.filters.departmentId
    );
  }, [options, configuration.filters.departmentId]);

  const availableStaff = React.useMemo(() => {
    const allStaff = options?.staffMembers ?? [];
    if (configuration.filters.departmentId === "all") return allStaff;
    return allStaff.filter(
      (s) =>
        !s.departmentId || s.departmentId === configuration.filters.departmentId ||
        s.historicalDepartmentIds?.includes(configuration.filters.departmentId)
    );
  }, [options, configuration.filters.departmentId]);

  return {
    options,
    optionsLoading,
    optionsError,
    reloadOptions,
    configuration,
    filterNotice,
    availableCategories,
    availableStaff,
    previewLoading,
    previewError,
    previewState: activePreviewState,
    isPreviewStale,
    staleReason,
    pdfState: activePdfState,
    selectPreset,
    setDatePreset,
    setCustomDates,
    setDetailLevel,
    setDepartmentFilter,
    setCategoryFilter,
    setStaffFilter,
    setTransactionTypeFilter,
    clearFilters,
    toggleSection,
    setSelectedSections,
    resetConfiguration,
    generatePreview,
    downloadPdf,
  };
}
