"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bell,
  CalendarCheck2,
  CheckCheck,
  ChevronRight,
  FileEdit,
  Image as ImageIcon,
  Minus,
} from "lucide-react";
import {
  AmountDisplay,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useAdminNotifications,
  type NotificationFilter,
} from "@/features/notifications/hooks/use-admin-notifications";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { AdminNotificationDetailDialog } from "./admin-notification-detail-dialog";

export function AdminNotificationsView() {
  const {
    overview,
    visibleNotifications,
    filter,
    setFilter,
    isLoading,
    error,
    actionError,
    isMarkingAll,
    selectedNotificationId,
    detailState,
    openNotificationDetail,
    closeNotificationDetail,
    markAllAsRead,
    reload,
  } = useAdminNotifications();

  if (isLoading && !overview) {
    return (
      <div className="space-y-5" aria-label="Loading Notification Centre">
        <PageHeader
          title="Notification Centre"
          description="Loading persistent Admin counter notifications..."
        />
        <LoadingState label="Loading Admin notifications" rows={4} />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="space-y-5">
        <PageHeader title="Notification Centre" />
        <ErrorState
          title="Unable to load notifications"
          description={error}
          onRetry={reload}
        />
      </div>
    );
  }

  const unreadCount = overview?.unreadCount ?? 0;
  const totalCount = overview?.totalCount ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 gap-2 text-[var(--foreground-secondary)]"
        >
          <Link href="/admin">
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        </Button>
      </div>

      <PageHeader
        title="Notification Centre"
        description="Persistent informational alerts when Staff record counter expenses (no approval required)."
        badge={
          <StatusBadge
            status={unreadCount > 0 ? "warning" : "active"}
            label={`${unreadCount} Unread`}
          />
        }
        actions={
          <Button
            type="button"
            variant="secondary"
            size="default"
            disabled={unreadCount === 0 || isMarkingAll}
            onClick={() => void markAllAsRead()}
            className="gap-2"
          >
            <CheckCheck className="size-4 text-[var(--primary)]" aria-hidden="true" />
            <span>{isMarkingAll ? "Updating..." : "Mark All as Read"}</span>
          </Button>
        }
      />

      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[16px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-4 text-sm text-[var(--foreground)] shadow-[var(--shadow-raised-sm)]"
        >
          <AlertCircle
            className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
            aria-hidden="true"
          />
          <span>{actionError}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs filter
          value={filter}
          onValueChange={(value) => {
            if (value === "all" || value === "unread") {
              setFilter(value as NotificationFilter);
            }
          }}
        >
          <TabsList aria-label="Filter notifications">
            <TabsTrigger value="all">All ({totalCount})</TabsTrigger>
            <TabsTrigger value="unread">Unread ({unreadCount})</TabsTrigger>
          </TabsList>
        </Tabs>

        <span className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
          <Bell className="size-3.5" aria-hidden="true" />
          <span>Unread count updates across navigation &amp; reload</span>
        </span>
      </div>

      {visibleNotifications.length === 0 ? (
        <EmptyState
          title={
            filter === "unread"
              ? "No unread notifications"
              : "No notifications yet"
          }
          description={
            filter === "unread"
              ? "All recorded expense alerts have been read."
              : "Informational expense alerts will appear here immediately when Staff record expenses."
          }
          action={
            filter === "unread" && totalCount > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setFilter("all")}
              >
                View All
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="p-2 sm:p-3">
            <div className="divide-y divide-[var(--border)]/50">
              {visibleNotifications.map((item) => {
                const isUnread = item.readAt === null;
                const isClosingSubmitted = item.type === "closing_submitted";
                const isClosingOverdue = item.type === "closing_overdue";
                const isCorrectionRequested =
                  item.type === "correction_requested";
                const isClosing = isClosingSubmitted || isClosingOverdue;
                const isNonExpense = isClosing || isCorrectionRequested;
                const RowIcon = isClosingOverdue
                  ? AlertTriangle
                  : isClosingSubmitted
                    ? CalendarCheck2
                    : isCorrectionRequested
                      ? FileEdit
                      : Minus;
                const rowTitle = isClosingOverdue
                  ? item.title
                  : isClosingSubmitted
                    ? item.title
                    : isCorrectionRequested
                      ? item.title
                      : "New Expense Recorded";

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void openNotificationDetail(item.id)}
                    className={cn(
                      "group flex min-h-16 w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] px-3.5 py-3.5 text-left transition-colors",
                      isUnread
                        ? "bg-white/60 hover:bg-white/80"
                        : "hover:bg-white/40",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        aria-hidden="true"
                        className={cn(
                          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[10px] shadow-[var(--shadow-raised-sm)]",
                          isClosingOverdue || isCorrectionRequested
                            ? "bg-[#855312]/12 text-[var(--warning)]"
                            : isClosingSubmitted
                              ? "bg-[#287653]/12 text-[var(--primary)]"
                              : isUnread
                                ? "bg-[#B64336]/12 text-[var(--destructive)]"
                                : "bg-[var(--surface-subtle)] text-[var(--muted-foreground)]"
                        )}
                      >
                        <RowIcon className="size-4" strokeWidth={2.25} />
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "text-sm text-[var(--foreground)]",
                              isUnread ? "font-bold" : "font-semibold"
                            )}
                          >
                            {rowTitle}
                          </span>
                          <Badge
                            variant={isUnread ? "warning" : "neutral"}
                            className="px-1.5 py-0.5 text-[10px]"
                          >
                            {isUnread ? "Unread" : "Read"}
                          </Badge>
                          {item.categoryName ? (
                            <Badge
                              variant="outline"
                              className="px-1.5 py-0.5 text-[10px]"
                            >
                              {item.categoryName}
                            </Badge>
                          ) : null}
                          {item.hasReceipt ? (
                            <Badge
                              variant="outline"
                              className="gap-1 px-1.5 py-0.5 text-[10px]"
                            >
                              <ImageIcon className="size-2.5" aria-hidden="true" />
                              <span>Receipt</span>
                            </Badge>
                          ) : null}
                        </div>

                        <p className="truncate text-xs font-medium text-[var(--foreground-secondary)]">
                          {isNonExpense ? item.message : (item.purpose ?? item.message)}
                        </p>

                        <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                          {item.actorName}
                          {item.departmentName ? ` · ${item.departmentName}` : ""}
                          {item.businessDate
                            ? ` · Day ${formatBusinessDate(item.businessDate)}`
                            : ""}
                          {` · ${formatDateTimeIST(item.createdAt)}`}
                          {item.transactionRef ? (
                            <span className="font-mono">
                              {` · ${item.transactionRef}`}
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {typeof item.amountPaise === "number" ? (
                        <AmountDisplay
                          paise={item.amountPaise}
                          tone={isNonExpense ? "default" : "negative"}
                          size="sm"
                        />
                      ) : null}
                      <ChevronRight
                        className="size-4 text-[var(--muted-foreground)] transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <AdminNotificationDetailDialog
        open={Boolean(selectedNotificationId)}
        onOpenChange={(open) => {
          if (!open) closeNotificationDetail();
        }}
        isLoading={detailState?.isLoading ?? false}
        detail={detailState?.detail ?? null}
        error={detailState?.error ?? null}
      />
    </div>
  );
}

