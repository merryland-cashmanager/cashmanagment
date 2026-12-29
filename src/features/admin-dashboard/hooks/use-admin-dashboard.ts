"use client";

import * as React from "react";
import { useDataRefresh } from "@/hooks/use-data-refresh";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { adminDashboardService } from "@/services";
import {
  useSessionStore,
} from "@/stores";
import type { AdminDashboardData } from "@shared/types/admin-screens";

interface AdminDashboardFetchResult {
  scopeKey: string;
  data: AdminDashboardData | null;
  error: string | null;
}

export function useAdminDashboard() {
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "admin" ? state.session.user.id : null
  );
  const businessDate = useIstBusinessDate();
  const scopeKey = sessionUserId ? `${sessionUserId}:${businessDate}` : "";

  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [fetchResult, setFetchResult] =
    React.useState<AdminDashboardFetchResult | null>(null);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  React.useEffect(() => {
    if (!sessionUserId || !scopeKey) return;
    let cancelled = false;
    const expectedUserId = sessionUserId;
    const currentScope = scopeKey;

    void adminDashboardService
      .getAdminDashboardData(businessDate)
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

  useDataRefresh(() => setRefreshNonce((n) => n + 1));

  const reload = React.useCallback(() => {
    setIsRefreshing(true);
    setRefreshNonce((n) => n + 1);
  }, []);

  const isCurrentScope =
    Boolean(scopeKey) && fetchResult?.scopeKey === scopeKey;

  return {
    data: isCurrentScope ? fetchResult?.data ?? null : null,
    businessDate,
    isLoading: Boolean(scopeKey) && (!isCurrentScope || isRefreshing),
    error: isCurrentScope ? fetchResult?.error ?? null : null,
    reload,
  };
}
