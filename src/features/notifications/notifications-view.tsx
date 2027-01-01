"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck2, CheckCheck, ChevronRight, FileEdit, Minus, TriangleAlert, type LucideIcon } from "lucide-react";
import { AmountDisplay, EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/shared";
import { Button, Card, CardContent, Tabs, TabsList, TabsTrigger } from "@/components/ui";
import { EntryDialog } from "@/features/transactions/entry-dialog";
import { useLiveData } from "@/hooks/use-live-data";
import { cn } from "@/lib/utils";
import { notificationService } from "@/services";
import { toast } from "@/stores";
import type { Notification, NotificationType } from "@shared/types/notification";
import { formatDateTimeIST } from "@shared/utils/dates";

const LOOK: Record<NotificationType, { icon: LucideIcon; className: string; href?: string }> = {
  expense_recorded: { icon: Minus, className: "bg-[var(--destructive-soft)] text-[var(--destructive)]" },
  closing_submitted: { icon: CalendarCheck2, className: "bg-[var(--success-soft)] text-[var(--primary)]", href: "/admin/closing" },
  closing_overdue: { icon: TriangleAlert, className: "bg-[var(--warning-soft)] text-[var(--warning)]", href: "/admin/closing" },
  closing_discrepancy: { icon: TriangleAlert, className: "bg-[var(--warning-soft)] text-[var(--warning)]", href: "/admin/closing" },
  correction_requested: { icon: FileEdit, className: "bg-[var(--warning-soft)] text-[var(--warning)]", href: "/admin/history?tab=corrections" },
};

export function NotificationsView() {
  const router = useRouter();
  const { data, error, reload } = useLiveData("notifications", () => notificationService.getNotificationsOverview());
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [openEntry, setOpenEntry] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  if (!data) {
    if (!error) return <PageSkeleton kind="list" label="Loading notifications" />;
    return <ErrorState title="Unable to open notifications" description={error} onRetry={() => void reload()} />;
  }

  async function markRead(ids: readonly string[]) {
    const result = await notificationService.markRead(ids);
    if (!result.ok) toast({ variant: "destructive", title: "Not marked as read", description: result.error.message });
  }

  async function markAll(items: readonly Notification[]) {
    setBusy(true);
    await markRead(items.map((item) => item.id));
    setBusy(false);
  }

  /** Goes straight to where the thing can be seen or answered. */
  function open(item: Notification) {
    if (item.readAt === null) void markRead([item.id]);
    const { href } = LOOK[item.type];
    if (href) router.push(href);
    else if (item.relatedTransactionId) setOpenEntry(item.relatedTransactionId);
  }

  const unread = data.notifications.filter((item) => item.readAt === null);
  const shown = unreadOnly ? unread : data.notifications;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        actions={
          unread.length > 0 ? (
            <Button variant="secondary" disabled={busy} onClick={() => void markAll(unread)}>
              <CheckCheck aria-hidden="true" />
              <span>Mark all as read</span>
            </Button>
          ) : undefined
        }
      />
      <Tabs filter value={unreadOnly ? "unread" : "all"} onValueChange={(next) => setUnreadOnly(next === "unread")}>
        <TabsList aria-label="Show">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">Unread ({data.unreadCount})</TabsTrigger>
        </TabsList>
      </Tabs>
      {shown.length === 0 ? (
        <EmptyState title={unreadOnly ? "All read" : "No notifications yet"} description="You hear here when staff add an expense, count the cash or ask for a fix." />
      ) : (
        <Card>
          <CardContent className="divide-y divide-[var(--hairline)] p-2 sm:p-3">
            {shown.map((item) => {
              const { icon: Icon, className } = LOOK[item.type];
              const isExpense = item.type === "expense_recorded";
              const isUnread = item.readAt === null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => open(item)}
                  className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-3 text-left transition-colors duration-150 hover:bg-white/45 active:bg-white/60 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
                >
                  <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-[10px] shadow-[var(--shadow-raised-sm)]", className)}>
                    <Icon className="size-4.5" strokeWidth={2.25} />
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className={cn("flex items-center gap-2 text-sm text-[var(--foreground)]", isUnread ? "font-semibold" : "font-medium")}>
                      {isUnread ? <span role="img" aria-label="Unread" className="size-2 shrink-0 rounded-full bg-[var(--destructive)]" /> : null}
                      <span className="min-w-0 break-words">{isExpense ? `${item.actorName} spent on ${item.categoryName ?? "an expense"}` : item.title}</span>
                    </span>
                    <span className="block text-sm break-words text-[var(--foreground-secondary)]">{isExpense ? item.purpose : item.message}</span>
                    <span className="block text-xs text-[var(--muted-foreground)]">{formatDateTimeIST(item.createdAt)}</span>
                  </span>
                  {isExpense && item.amountPaise !== undefined ? <AmountDisplay paise={item.amountPaise} size="sm" className="shrink-0 font-semibold" /> : null}
                  <ChevronRight className="size-4 shrink-0 text-[var(--muted-foreground)] max-sm:hidden" aria-hidden="true" />
                </button>
              );
            })}
          </CardContent>
        </Card>
      )}
      <EntryDialog id={openEntry} onClose={() => setOpenEntry(null)} />
    </div>
  );
}
