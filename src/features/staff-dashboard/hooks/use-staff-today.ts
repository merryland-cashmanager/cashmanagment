"use client";

import * as React from "react";
import { useDataRefresh } from "@/hooks/use-data-refresh";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import {
  filterStaffTodayTransactions,
  type StaffTransactionTypeFilter,
} from "@/features/staff-dashboard/selectors/staff-selectors";
import { staffWorkspaceService } from "@/services";
import {
  useSessionStore,
} from "@/stores";
import type { StaffTodayWorkspaceData } from "@shared/types/staff-screens";
import type { StaffSafeTransaction } from "@shared/types/transaction";

interface TodayFetchResult {
  scopeKey: string;
  data: StaffTodayWorkspaceData | null;
  error: string | null;
}

interface ScopedFilters {
  scopeKey: string;
  typeFilter: StaffTransactionTypeFilter;
  categoryId: string;
  searchQuery: string;
}

interface ScopedDetail {
  scopeKey: string;
  selectedTransactionId: string | null;
  isLoading: boolean;
  transaction: StaffSafeTransaction | null;
  error: string | null;
}

export function useStaffToday() {
  const sessionUserId = useSessionStore(
    (state) => state.session?.user.id ?? null
  );
  const businessDate = useIstBusinessDate();
  const scopeKey = sessionUserId ? `${sessionUserId}:${businessDate}` : "";

  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [fetchResult, setFetchResult] = React.useState<TodayFetchResult | null>(
    null
  );
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const [scopedFilters, setScopedFilters] = React.useState<ScopedFilters>({
    scopeKey: "",
    typeFilter: "all",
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

    void staffWorkspaceService
      .getStaffTodayWorkspace(businessDate)
      .then((result) => {
        if (cancelled) return;
        if (useSessionStore.getState().session?.user.id !== expectedUserId) {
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

  useDataRefresh(() => setRefreshNonce((n) => n + 1));

  const reload = React.useCallback(() => {
    setIsRefreshing(true);
    setRefreshNonce((n) => n + 1);
  }, []);

  const typeFilter: StaffTransactionTypeFilter =
    scopedFilters.scopeKey === scopeKey ? scopedFilters.typeFilter : "all";
  const categoryId: string =
    scopedFilters.scopeKey === scopeKey ? scopedFilters.categoryId : "all";
  const searchQuery: string =
    scopedFilters.scopeKey === scopeKey ? scopedFilters.searchQuery : "";

  const setTypeFilter = React.useCallback(
    (next: StaffTransactionTypeFilter) => {
      setScopedFilters((prev) => ({
        scopeKey,
        typeFilter: next,
        categoryId: prev.scopeKey === scopeKey ? prev.categoryId : "all",
        searchQuery: prev.scopeKey === scopeKey ? prev.searchQuery : "",
      }));
    },
    [scopeKey]
  );

  const setCategoryId = React.useCallback(
    (next: string) => {
      setScopedFilters((prev) => ({
        scopeKey,
        typeFilter: prev.scopeKey === scopeKey ? prev.typeFilter : "all",
        categoryId: next,
        searchQuery: prev.scopeKey === scopeKey ? prev.searchQuery : "",
      }));
    },
    [scopeKey]
  );

  const setSearchQuery = React.useCallback(
    (next: string) => {
      setScopedFilters((prev) => ({
        scopeKey,
        typeFilter: prev.scopeKey === scopeKey ? prev.typeFilter : "all",
        categoryId: prev.scopeKey === scopeKey ? prev.categoryId : "all",
        searchQuery: next,
      }));
    },
    [scopeKey]
  );

  const resetFilters = React.useCallback(() => {
    setScopedFilters({
      scopeKey,
      typeFilter: "all",
      categoryId: "all",
      searchQuery: "",
    });
  }, [scopeKey]);

  const openTransactionDetail = React.useCallback(
    async (transactionId: string) => {
      const detailReqId = ++detailRequestRef.current;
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
        await staffWorkspaceService.getAuthorizedTransactionDetail(
          transactionId,
          businessDate
        );

      if (detailReqId !== detailRequestRef.current) return;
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
    [sessionUserId, businessDate, scopeKey]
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
    return filterStaffTodayTransactions(activeData.transactions, {
      typeFilter,
      categoryId,
      searchQuery,
    });
  }, [activeData, typeFilter, categoryId, searchQuery]);

  const activeDetail = scopedDetail.scopeKey === scopeKey ? scopedDetail : null;

  return {
    data: activeData,
    businessDate,
    isLoading: Boolean(scopeKey) && (!isCurrentScope || isRefreshing),
    error: isCurrentScope ? fetchResult?.error ?? null : null,
    typeFilter,
    setTypeFilter,
    categoryId,
    setCategoryId,
    searchQuery,
    setSearchQuery,
    resetFilters,
    filteredTransactions,
    selectedTransactionId: activeDetail?.selectedTransactionId ?? null,
    detailState: {
      isLoading: activeDetail?.isLoading ?? false,
      transaction: activeDetail?.transaction ?? null,
      error: activeDetail?.error ?? null,
    },
    openTransactionDetail,
    closeTransactionDetail,
    reload,
  };
}
