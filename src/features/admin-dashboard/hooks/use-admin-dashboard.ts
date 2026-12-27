"use client";

import * as React from "react";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { adminDashboardService } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  useSessionStore,
} from "@/stores";
import type { AdminDashboardData } from "@/types";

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
