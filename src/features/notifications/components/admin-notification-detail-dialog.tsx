"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarCheck2,
  FileEdit,
  Image as ImageIcon,
  Minus,
} from "lucide-react";
import {
  AmountDisplay,
  ErrorState,
  LoadingState,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { adminDashboardService } from "@/services";
import { useSessionStore } from "@/stores";
import { formatReceiptFileSize } from "@/stores/receipt-storage";
import type { AdminNotificationDetailData } from "@/types";

export interface AdminNotificationDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isLoading: boolean;
  detail: AdminNotificationDetailData | null;
  error: string | null;
}

interface ReceiptPreviewState {
  scopeKey: string;
  objectUrl: string | null;
  error: string | null;
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="text-xs font-medium text-[var(--muted-foreground)]">
        {label}
      </dt>
      <dd className="text-sm font-medium text-[var(--foreground)] sm:text-right">
        {value}
      </dd>
    </div>
  );
}

export function AdminNotificationDetailDialog({
  open,
  onOpenChange,
  isLoading,
  detail,
  error,
}: AdminNotificationDetailDialogProps) {
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "admin" ? state.session.user.id : null
  );

  const notification = detail?.notification ?? null;
  const linkedTx = detail?.linkedTransaction ?? null;
  const attachment = linkedTx?.receiptAttachment;
  const receiptScopeKey =
    open && linkedTx && attachment && sessionUserId
      ? `${sessionUserId}:notif:${linkedTx.id}:${attachment.id}`
      : "";

  const [receiptState, setReceiptState] =
    React.useState<ReceiptPreviewState | null>(null);

  React.useEffect(() => {
    if (!receiptScopeKey || !linkedTx || !attachment) return;
    let cancelled = false;
    let createdUrl: string | null = null;
    const currentScope = receiptScopeKey;
    const expectedUserId = sessionUserId;

    void adminDashboardService
      .getAuthorizedAdminReceiptBlob(linkedTx.id, attachment.id)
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
        if (!result.ok) {
          setReceiptState({
            scopeKey: currentScope,
            objectUrl: null,
            error: result.error.message,
          });
          return;
        }
        createdUrl = URL.createObjectURL(result.data.blob);
        setReceiptState({
          scopeKey: currentScope,
          objectUrl: createdUrl,
          error: null,
        });
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [receiptScopeKey, linkedTx, attachment, sessionUserId]);

  const activeReceipt =
    receiptScopeKey && receiptState?.scopeKey === receiptScopeKey
      ? receiptState
      : null;
  const isReceiptLoading = Boolean(receiptScopeKey) && !activeReceipt;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Notification Details</DialogTitle>
          <DialogDescription>
            Informational expense alert — reading does not alter cash balances.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4">
          {isLoading ? (
            <LoadingState label="Loading notification details..." rows={3} />
          ) : error ? (
            <ErrorState title="Notification unavailable" description={error} />
          ) : notification ? (
            <div className="space-y-4">
              {(() => {
                const isClosing =
                  notification.type === "closing_submitted" ||
                  notification.type === "closing_overdue";
                const isOverdue = notification.type === "closing_overdue";
                const isCorrectionReq =
                  notification.type === "correction_requested";
                const HeaderIcon = isOverdue
                  ? AlertTriangle
                  : isClosing
                    ? CalendarCheck2
                    : isCorrectionReq
                      ? FileEdit
                      : Minus;
                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[var(--surface)] p-4 shadow-[var(--shadow-recessed-sm)]">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div
                          aria-hidden="true"
                          className={`flex size-10 shrink-0 items-center justify-center rounded-[12px] ${
                            isOverdue || isCorrectionReq
                              ? "bg-[#855312]/12 text-[var(--warning)]"
                              : isClosing
                                ? "bg-[#287653]/12 text-[var(--primary)]"
                                : "bg-[#B64336]/12 text-[var(--destructive)]"
                          }`}
                        >
                          <HeaderIcon className="size-5" strokeWidth={2.25} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={
                                isOverdue || isCorrectionReq
                                  ? "warning"
                                  : isClosing
                                    ? "primary"
                                    : "destructive"
                              }
                            >
                              {isOverdue
                                ? "Overdue Closing"
                                : isClosing
                                  ? "Daily Closing Submitted"
                                  : isCorrectionReq
                                    ? "Correction Requested"
                                    : "New Expense Recorded"}
                            </Badge>
                            <Badge variant="neutral">
                              {notification.readAt ? "Read" : "Unread"}
                            </Badge>
                            {linkedTx?.isProvisionalCategory ? (
                              <Badge variant="warning">Provisional Category</Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 truncate text-sm font-semibold text-[var(--foreground)]">
                            {isClosing || isCorrectionReq
                              ? notification.title
                              : (notification.categoryName ?? "Expense")}
                          </p>
                        </div>
                      </div>

                      {typeof notification.amountPaise === "number" ? (
                        <AmountDisplay
                          paise={notification.amountPaise}
                          tone={isClosing || isCorrectionReq ? "default" : "negative"}
                          size="lg"
                        />
                      ) : null}
                    </div>

                    <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface)] px-4 py-1 shadow-[var(--shadow-recessed-sm)]">
                      <DetailRow
                        label="Event Type"
                        value={
                          isOverdue
                            ? "Overdue Daily Closing (Informational)"
                            : isClosing
                              ? "Daily Closing Submitted (Informational)"
                              : isCorrectionReq
                                ? "Correction Request (Requires Admin Review)"
                                : "Expense Recorded (Informational)"
                        }
                      />
                      <DetailRow
                        label={
                          isClosing
                            ? "Submitted / Reported By"
                            : isCorrectionReq
                              ? "Requested By"
                              : "Recorded By"
                        }
                        value={notification.actorName}
                      />
                      {notification.departmentName ? (
                        <DetailRow
                          label="Department"
                          value={notification.departmentName}
                        />
                      ) : null}
                      <DetailRow
                        label={isClosing || isCorrectionReq ? "Summary" : "Purpose"}
                        value={
                          isClosing
                            ? notification.message
                            : isCorrectionReq
                              ? `${notification.message} · Reason: ${notification.purpose ?? "—"}`
                              : (notification.purpose ??
                                linkedTx?.purpose ??
                                notification.message)
                        }
                      />
                      {notification.transactionRef ? (
                        <DetailRow
                          label="Transaction Reference"
                          value={
                            <span className="font-mono text-xs">
                              {notification.transactionRef}
                            </span>
                          }
                        />
                      ) : null}
                      {notification.businessDate ? (
                        <DetailRow
                          label="Business Date"
                          value={formatBusinessDate(notification.businessDate)}
                        />
                      ) : null}
                      <DetailRow
                        label="Created At"
                        value={formatDateTimeIST(notification.createdAt)}
                      />
                      {notification.readAt ? (
                        <DetailRow
                          label="Read At"
                          value={formatDateTimeIST(notification.readAt)}
                        />
                      ) : null}
                      {typeof notification.balanceSnapshotAtEventPaise === "number" ? (
                        <DetailRow
                          label={
                            isClosing
                              ? "Expected counter balance at event"
                              : "Shared balance at the time of expense"
                          }
                          value={
                            <span className="tabular-nums-inr font-semibold">
                              {formatINR(notification.balanceSnapshotAtEventPaise)}
                            </span>
                          }
                        />
                      ) : null}
                      {linkedTx?.recipient ? (
                        <DetailRow
                          label="Paid To / Recipient"
                          value={linkedTx.recipient}
                        />
                      ) : null}
                      {linkedTx?.remarks ? (
                        <DetailRow label="Remarks" value={linkedTx.remarks} />
                      ) : null}
                    </dl>

                    {isClosing ? (
                      <div className="flex justify-end">
                        <Button asChild size="sm" className="min-h-11">
                          <Link href="/admin/closing">Open Daily Closing</Link>
                        </Button>
                      </div>
                    ) : null}
                  </>
                );
              })()}

              {detail?.linkedTransactionMissing ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-[14px] border border-[var(--warning)]/35 bg-[var(--warning-soft)] p-3.5 text-xs text-[var(--foreground-secondary)]"
                >
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
                    aria-hidden="true"
                  />
                  <span>
                    Linked transaction details could not be found in local
                    ledger storage; this notification summary remains preserved.
                  </span>
                </div>
              ) : null}

              {attachment ? (
                <div className="space-y-2.5 rounded-[14px] border border-white/50 bg-[var(--surface)] p-4 shadow-[var(--shadow-recessed-sm)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                      <ImageIcon
                        className="size-3.5 text-[var(--primary)]"
                        aria-hidden="true"
                      />
                      <span>Receipt Photo</span>
                    </div>
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {attachment.fileName} ·{" "}
                      {formatReceiptFileSize(attachment.sizeBytes)}
                    </span>
                  </div>

                  {isReceiptLoading ? (
                    <Skeleton
                      className="h-44 w-full rounded-[12px]"
                      aria-label="Loading receipt image"
                    />
                  ) : activeReceipt?.objectUrl ? (
                    <div className="overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface-subtle)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeReceipt.objectUrl}
                        alt={`Receipt for ${notification.transactionRef ?? "expense"}`}
                        className="max-h-72 w-full object-contain"
                      />
                    </div>
                  ) : activeReceipt?.error ? (
                    <p
                      role="alert"
                      className="text-xs text-[var(--destructive)]"
                    >
                      {activeReceipt.error}
                    </p>
                  ) : null}
                </div>
              ) : notification.hasReceipt ? (
                <p className="text-xs text-[var(--muted-foreground)]">
                  Receipt was flagged on this alert, but the local attachment is
                  unavailable on this browser profile.
                </p>
              ) : null}

              <Separator />

              <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                <Bell className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Informational notification only — expenses deduct immediately
                  without Admin approval.
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          {detail?.notification.type === "correction_requested" ? (
            <Button asChild size="sm" className="min-h-11 gap-1.5">
              <Link
                href="/admin/history?tab=corrections"
                onClick={() => onOpenChange(false)}
              >
                <FileEdit className="size-4" aria-hidden="true" />
                <span>Open Correction Queue</span>
              </Link>
            </Button>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => onOpenChange(false)}
            className="min-h-11"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

