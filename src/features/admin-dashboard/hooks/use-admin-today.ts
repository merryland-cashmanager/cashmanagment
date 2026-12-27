"use client";

import * as React from "react";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import {
  computeFilteredActivitySummary,
  filterAdminTodayTransactions,
  type AdminTransactionTypeFilter,
} from "@/features/admin-dashboard/selectors/admin-selectors";
import { adminDashboardService } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  useSessionStore,
} from "@/stores";
import type { AdminSafeTransaction, AdminTodayActivityData } from "@/types";

interface AdminTodayFetchResult {
  scopeKey: string;
  data: AdminTodayActivityData | null;
  error: string | null;
}

interface ScopedFilters {
  scopeKey: string;
  typeFilter: AdminTransactionTypeFilter;
  departmentId: string;
  actorUserId: string;
  categoryId: string;
  searchQuery: string;
}

interface ScopedDetail {
  scopeKey: string;
  selectedTransactionId: string | null;
  isLoading: boolean;
  transaction: AdminSafeTransaction | null;
  error: string | null;
}

export function useAdminToday() {
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "admin" ? state.session.user.id : null
  );
  const businessDate = useIstBusinessDate();
  const scopeKey = sessionUserId ? `${sessionUserId}:${businessDate}` : "";

  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [fetchResult, setFetchResult] =
    React.useState<AdminTodayFetchResult | null>(null);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const [scopedFilters, setScopedFilters] = React.useState<ScopedFilters>({
    scopeKey: "",
    typeFilter: "all",
    departmentId: "all",
    actorUserId: "all",
    categoryId: "all",
    searchQuery: "",
  });

  const [scopedDetail, setScopedDetail] = React.useState<ScopedDetail>({
    scopeKey: "",
    selectedTransactionId: null,
    isLoading: false,
    transaction: null,
    error: null,
  });
  const detailRequestRef = React.useRef(0);

  React.useEffect(() => {
    if (!sessionUserId || !scopeKey) return;
    let cancelled = false;
    const expectedUserId = sessionUserId;
    const currentScope = scopeKey;

    void adminDashboardService
      .getAdminTodayTransactions(businessDate)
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
        setFetchResult({
          scopeKey: currentScope,
          data: result.ok ? result.data : null,
          error: result.ok ? null : result.error.message,
        });
        setIsRefreshing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionUserId, businessDate, scopeKey, refreshNonce]);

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

  const reload = React.useCallback(() => {
    setIsRefreshing(true);
    setRefreshNonce((n) => n + 1);
  }, []);

  const isSameFilterScope = scopedFilters.scopeKey === scopeKey;
  const typeFilter: AdminTransactionTypeFilter = isSameFilterScope
    ? scopedFilters.typeFilter
    : "all";
  const departmentId = isSameFilterScope ? scopedFilters.departmentId : "all";
  const actorUserId = isSameFilterScope ? scopedFilters.actorUserId : "all";
  const categoryId = isSameFilterScope ? scopedFilters.categoryId : "all";
  const searchQuery = isSameFilterScope ? scopedFilters.searchQuery : "";

  const updateFilter = React.useCallback(
    (patch: Partial<Omit<ScopedFilters, "scopeKey">>) => {
      setScopedFilters((prev) => {
        const base =
          prev.scopeKey === scopeKey
            ? prev
            : {
                scopeKey,
                typeFilter: "all" as AdminTransactionTypeFilter,
                departmentId: "all",
                actorUserId: "all",
                categoryId: "all",
                searchQuery: "",
              };
        return {
          ...base,
          scopeKey,
          ...patch,
        };
      });
    },
    [scopeKey]
  );

  const resetFilters = React.useCallback(() => {
    setScopedFilters({
      scopeKey,
      typeFilter: "all",
      departmentId: "all",
      actorUserId: "all",
      categoryId: "all",
      searchQuery: "",
    });
  }, [scopeKey]);

  const openTransactionDetail = React.useCallback(
    async (transactionId: string) => {
      const reqId = ++detailRequestRef.current;
      const expectedUserId = sessionUserId;
      const currentScope = scopeKey;

      setScopedDetail({
        scopeKey: currentScope,
        selectedTransactionId: transactionId,
        isLoading: true,
        transaction: null,
        error: null,
      });

      const result =
        await adminDashboardService.getAuthorizedAdminTransactionDetail(
          transactionId
        );

      if (reqId !== detailRequestRef.current) return;
      if (useSessionStore.getState().session?.user.id !== expectedUserId) {
        return;
      }

      setScopedDetail({
        scopeKey: currentScope,
        selectedTransactionId: transactionId,
        isLoading: false,
        transaction: result.ok ? result.data : null,
        error: result.ok ? null : result.error.message,
      });
    },
    [sessionUserId, scopeKey]
  );

  const closeTransactionDetail = React.useCallback(() => {
    detailRequestRef.current += 1;
    setScopedDetail({
      scopeKey,
      selectedTransactionId: null,
      isLoading: false,
      transaction: null,
      error: null,
    });
  }, [scopeKey]);

  const isCurrentScope =
    Boolean(scopeKey) && fetchResult?.scopeKey === scopeKey;
  const activeData = isCurrentScope ? fetchResult?.data ?? null : null;

  const filteredTransactions = React.useMemo(() => {
    if (!activeData) return [];
    return filterAdminTodayTransactions(activeData.transactions, {
      typeFilter,
      departmentId,
      actorUserId,
      categoryId,
      searchQuery,
    });
  }, [
    activeData,
    typeFilter,
    departmentId,
    actorUserId,
    categoryId,
    searchQuery,
  ]);

  const filteredSummary = React.useMemo(
    () => computeFilteredActivitySummary(filteredTransactions),
    [filteredTransactions]
  );

  const activeDetail = scopedDetail.scopeKey === scopeKey ? scopedDetail : null;

  return {
    data: activeData,
    businessDate,
    isLoading: Boolean(scopeKey) && (!isCurrentScope || isRefreshing),
    error: isCurrentScope ? fetchResult?.error ?? null : null,
    typeFilter,
    departmentId,
    actorUserId,
    categoryId,
    searchQuery,
    setTypeFilter: (next: AdminTransactionTypeFilter) =>
      updateFilter({ typeFilter: next }),
    setDepartmentId: (next: string) => updateFilter({ departmentId: next }),
    setActorUserId: (next: string) => updateFilter({ actorUserId: next }),
    setCategoryId: (next: string) => updateFilter({ categoryId: next }),
    setSearchQuery: (next: string) => updateFilter({ searchQuery: next }),
    resetFilters,
    filteredTransactions,
    filteredSummary,
    selectedTransactionId: activeDetail?.selectedTransactionId ?? null,
    detailState: activeDetail,
    openTransactionDetail,
    closeTransactionDetail,
    reload,
  };
}
