"use client";

import * as React from "react";
import { notificationService } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  toast,
  useSessionStore,
} from "@/stores";
import type {
  AdminNotificationDetailData,
  AdminNotificationsOverview,
} from "@/types";

export type NotificationFilter = "all" | "unread";

interface NotificationsFetchResult {
  userId: string;
  data: AdminNotificationsOverview | null;
  error: string | null;
}

interface ScopedNotificationDetail {
  userId: string;
  selectedId: string | null;
  isLoading: boolean;
  detail: AdminNotificationDetailData | null;
  error: string | null;
}

export function useAdminNotifications() {
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "admin" ? state.session.user.id : null
  );

  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [fetchResult, setFetchResult] =
    React.useState<NotificationsFetchResult | null>(null);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const [filterState, setFilterState] = React.useState<{
    userId: string;
    filter: NotificationFilter;
  }>({ userId: "", filter: "all" });

  const [detailState, setDetailState] =
    React.useState<ScopedNotificationDetail>({
      userId: "",
      selectedId: null,
      isLoading: false,
      detail: null,
      error: null,
    });
  const detailReqRef = React.useRef(0);

  const [isMarkingAll, setIsMarkingAll] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!sessionUserId) return;
    let cancelled = false;
    const expectedUserId = sessionUserId;

    void notificationService.getNotificationsOverview().then((result) => {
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
        userId: expectedUserId,
        data: result.ok ? result.data : null,
        error: result.ok ? null : result.error.message,
      });
      setIsRefreshing(false);
    });

    return () => {
      cancelled = true;
    };
  }, [sessionUserId, refreshNonce]);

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
    setActionError(null);
    setRefreshNonce((n) => n + 1);
  }, []);

  const isCurrentUser =
    Boolean(sessionUserId) && fetchResult?.userId === sessionUserId;
  const overview = isCurrentUser ? fetchResult?.data ?? null : null;

  const filter: NotificationFilter =
    sessionUserId && filterState.userId === sessionUserId
      ? filterState.filter
      : "all";

  const setFilter = React.useCallback(
    (next: NotificationFilter) => {
      if (!sessionUserId) return;
      setFilterState({ userId: sessionUserId, filter: next });
    },
    [sessionUserId]
  );

  const visibleNotifications = React.useMemo(() => {
    const all = overview?.notifications ?? [];
    if (filter === "unread") {
      return all.filter((item) => item.readAt === null);
    }
    return all;
  }, [overview, filter]);

  const openNotificationDetail = React.useCallback(
    async (notificationId: string) => {
      if (!sessionUserId) return;
      const reqId = ++detailReqRef.current;
      const expectedUserId = sessionUserId;
      setActionError(null);

      setDetailState({
        userId: expectedUserId,
        selectedId: notificationId,
        isLoading: true,
        detail: null,
        error: null,
      });

      const result = await notificationService.getAdminNotificationDetail(
        notificationId,
        { markAsRead: true }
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
        userId: expectedUserId,
        selectedId: notificationId,
        isLoading: false,
        detail: result.ok ? result.data : null,
        error: result.ok ? null : result.error.message,
      });

      if (result.ok) {
        setRefreshNonce((n) => n + 1);
      }
    },
    [sessionUserId]
  );

  const closeNotificationDetail = React.useCallback(() => {
    detailReqRef.current += 1;
    setDetailState({
      userId: sessionUserId ?? "",
      selectedId: null,
      isLoading: false,
      detail: null,
      error: null,
    });
  }, [sessionUserId]);

  const markAllAsRead = React.useCallback(async () => {
    if (!sessionUserId || !overview || isMarkingAll) return;
    const unreadSnapshotIds = overview.notifications
      .filter((item) => item.readAt === null)
      .map((item) => item.id);
    if (unreadSnapshotIds.length === 0) return;

    const expectedUserId = sessionUserId;
    setIsMarkingAll(true);
    setActionError(null);

    try {
      const result =
        await notificationService.markAllNotificationsRead(unreadSnapshotIds);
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
      if (result.data.markedCount > 0) {
        toast({
          variant: "success",
          title: "Notifications marked as read",
          description: `${result.data.markedCount} alert${
            result.data.markedCount === 1 ? "" : "s"
          } updated.`,
        });
      }
      setRefreshNonce((n) => n + 1);
    } finally {
      setIsMarkingAll(false);
    }
  }, [sessionUserId, overview, isMarkingAll]);

  const activeDetail =
    sessionUserId && detailState.userId === sessionUserId ? detailState : null;

  return {
    overview,
    visibleNotifications,
    filter,
    setFilter,
    isLoading: Boolean(sessionUserId) && (!isCurrentUser || isRefreshing),
    error: isCurrentUser ? fetchResult?.error ?? null : null,
    actionError,
    isMarkingAll,
    selectedNotificationId: activeDetail?.selectedId ?? null,
    detailState: activeDetail,
    openNotificationDetail,
    closeNotificationDetail,
    markAllAsRead,
    reload,
  };
}
