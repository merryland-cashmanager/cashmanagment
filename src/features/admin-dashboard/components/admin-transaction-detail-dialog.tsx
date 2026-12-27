"use client";

import * as React from "react";
import {
  FileEdit,
  HandCoins,
  Image as ImageIcon,
  Link2,
  Minus,
  Plus,
  SlidersHorizontal,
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
import { AdminCorrectionDialog } from "@/features/corrections/components/admin-correction-dialog";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { adminDashboardService } from "@/services";
import { useSessionStore } from "@/stores";
import { formatReceiptFileSize } from "@/stores/receipt-storage";
import type { AdminSafeTransaction } from "@/types";

export interface AdminTransactionDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isLoading: boolean;
  transaction: AdminSafeTransaction | null;
  error: string | null;
  onSelectRelatedTransaction?: (transactionId: string) => void;
  onCorrectionCommitted?: () => void;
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

const DIALOG_META = {
  cash_in: {
    label: "Cash In",
    variant: "success" as const,
    iconBg: "bg-[#1F6D47]/12 text-[var(--success)]",
    Icon: Plus,
  },
  expense: {
    label: "Expense",
    variant: "destructive" as const,
    iconBg: "bg-[#B64336]/12 text-[var(--destructive)]",
    Icon: Minus,
  },
  handover: {
    label: "Cash Handover",
    variant: "warning" as const,
    iconBg: "bg-[#855312]/12 text-[var(--warning)]",
    Icon: HandCoins,
  },
  adjustment: {
    label: "Signed Adjustment",
    variant: "outline" as const,
    iconBg: "bg-[var(--surface-subtle)] text-[var(--foreground)]",
    Icon: SlidersHorizontal,
  },
};

export function AdminTransactionDetailDialog({
  open,
  onOpenChange,
  isLoading,
  transaction,
  error,
  onSelectRelatedTransaction,
  onCorrectionCommitted,
}: AdminTransactionDetailDialogProps) {
  const [correctionOpen, setCorrectionOpen] = React.useState(false);
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "admin" ? state.session.user.id : null
  );
  const attachment =
    transaction?.type === "expense"
      ? transaction.receiptAttachment
      : undefined;
  const receiptScopeKey =
    open && transaction && attachment && sessionUserId
      ? `${sessionUserId}:${transaction.id}:${attachment.id}`
      : "";

  const [receiptState, setReceiptState] =
    React.useState<ReceiptPreviewState | null>(null);

  React.useEffect(() => {
    if (!receiptScopeKey || !transaction || !attachment) return;
    let cancelled = false;
    let createdUrl: string | null = null;
    const currentScope = receiptScopeKey;
    const expectedUserId = sessionUserId;

    void adminDashboardService
      .getAuthorizedAdminReceiptBlob(transaction.id, attachment.id)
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
  }, [receiptScopeKey, transaction, attachment, sessionUserId]);

  const activeReceiptState =
    receiptScopeKey && receiptState?.scopeKey === receiptScopeKey
      ? receiptState
      : null;
  const isReceiptLoading = Boolean(receiptScopeKey) && !activeReceiptState;

  const meta = transaction ? DIALOG_META[transaction.type] : null;
  const Icon = meta?.Icon ?? Plus;

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Admin Transaction Details</DialogTitle>
          <DialogDescription>
            Read-only Admin view across the shared physical cash counter.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4">
          {isLoading ? (
            <LoadingState label="Verifying transaction access..." rows={3} />
          ) : error ? (
            <ErrorState title="Record unavailable" description={error} />
          ) : transaction && meta ? (
            <div className="space-y-4">
              {/* Amount Summary Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[var(--surface)] p-4 shadow-[var(--shadow-recessed-sm)]">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    aria-hidden="true"
                    className={`flex size-10 shrink-0 items-center justify-center rounded-[12px] ${meta.iconBg}`}
                  >
                    <Icon className="size-5" strokeWidth={2.25} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {transaction.isProvisionalCategory ? (
                        <Badge variant="warning">Provisional Category</Badge>
                      ) : null}
                      {transaction.effectiveStatus === "superseded" ? (
                        <Badge variant="outline">Superseded</Badge>
                      ) : transaction.entryRole === "reversal" ? (
                        <Badge variant="warning">Accounting Reversal</Badge>
                      ) : transaction.entryRole === "replacement" ? (
                        <Badge variant="success">Replacement Entry</Badge>
                      ) : null}
                      {transaction.pendingCorrectionRequestRef ? (
                        <Badge variant="warning">
                          Request {transaction.pendingCorrectionRequestRef}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-[var(--foreground)]">
                      {transaction.categoryName}
                    </p>
                    {transaction.currentCategoryName ? (
                      <p className="text-[11px] text-[var(--foreground-muted)]">
                        Current catalog name: {transaction.currentCategoryName}
                      </p>
                    ) : null}
                  </div>
                </div>

                <AmountDisplay
                  paise={transaction.amountPaise}
                  tone={
                    transaction.entryRole === "reversal"
                      ? transaction.amountPaise >= 0
                        ? "positive"
                        : "negative"
                      : transaction.type === "cash_in"
                        ? "positive"
                        : transaction.type === "adjustment" &&
                            transaction.amountPaise >= 0
                          ? "positive"
                          : "negative"
                  }
                  showPlus={
                    transaction.entryRole === "reversal"
                      ? transaction.amountPaise > 0
                      : transaction.type === "cash_in" ||
                        (transaction.type === "adjustment" &&
                          transaction.amountPaise > 0)
                  }
                  size="lg"
                />
              </div>

              <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface)] px-4 py-1 shadow-[var(--shadow-recessed-sm)]">
                <DetailRow
                  label="Transaction Reference"
                  value={
                    <span className="font-mono text-xs">
                      {transaction.referenceCode} ({transaction.id})
                    </span>
                  }
                />
                <DetailRow label="Recorded By" value={transaction.actorName} />
                <DetailRow
                  label="Department"
                  value={transaction.departmentName}
                />
                <DetailRow
                  label="Business Date (IST)"
                  value={formatBusinessDate(transaction.businessDate)}
                />
                <DetailRow
                  label="Created At"
                  value={formatDateTimeIST(transaction.createdAt)}
                />

                {transaction.backdateReason && <DetailRow label="Earlier entry reason" value={transaction.backdateReason} />}
                {transaction.type === "cash_in" && transaction.collectionMode ? (
                  <DetailRow
                    label="Collection Mode"
                    value={
                      transaction.collectionMode === "consolidated"
                        ? "Consolidated"
                        : "Individual"
                    }
                  />
                ) : null}

                {transaction.type === "cash_in" && transaction.customerName ? (
                  <DetailRow
                    label="Customer / Patient"
                    value={transaction.customerName}
                  />
                ) : null}

                {transaction.type === "cash_in" &&
                transaction.consolidatedReference ? (
                  <DetailRow
                    label="Consolidated Reference"
                    value={
                      <span className="font-mono text-xs">
                        {transaction.consolidatedReference}
                      </span>
                    }
                  />
                ) : null}

                {transaction.type === "cash_in" &&
                typeof transaction.salesCount === "number" ? (
                  <DetailRow
                    label="Sales Count"
                    value={String(transaction.salesCount)}
                  />
                ) : null}

                {transaction.type === "expense" && transaction.purpose ? (
                  <DetailRow label="Purpose" value={transaction.purpose} />
                ) : null}

                {transaction.type === "expense" && transaction.recipient ? (
                  <DetailRow
                    label="Paid To / Recipient"
                    value={transaction.recipient}
                  />
                ) : null}

                {transaction.type === "handover" &&
                transaction.sourceReference ? (
                  <DetailRow
                    label="Cash Source"
                    value={transaction.sourceReference}
                  />
                ) : null}

                {transaction.type === "handover" &&
                transaction.receivedByName ? (
                  <DetailRow
                    label="Received By"
                    value={transaction.receivedByName}
                  />
                ) : null}

                {transaction.type === "handover" &&
                transaction.physicalReceiptConfirmed ? (
                  <DetailRow
                    label="Physical Receipt"
                    value={
                      transaction.physicalReceiptConfirmedAt
                        ? `Confirmed (${formatDateTimeIST(
                            transaction.physicalReceiptConfirmedAt
                          )})`
                        : "Confirmed by Admin"
                    }
                  />
                ) : null}

                {transaction.type === "adjustment" &&
                transaction.adjustmentReason ? (
                  <DetailRow
                    label="Adjustment Reason"
                    value={transaction.adjustmentReason}
                  />
                ) : null}

                {transaction.remarks ? (
                  <DetailRow label="Remarks" value={transaction.remarks} />
                ) : null}
              </dl>

              {attachment ? (
                <div className="space-y-2.5 rounded-[14px] border border-white/50 bg-[var(--surface)] p-4 shadow-[var(--shadow-recessed-sm)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                      <ImageIcon
                        className="size-3.5 text-[var(--primary)]"
                        aria-hidden="true"
                      />
                      <span>Attached Receipt</span>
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
                  ) : activeReceiptState?.objectUrl ? (
                    <div className="overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface-subtle)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeReceiptState.objectUrl}
                        alt={`Receipt for ${transaction.referenceCode}`}
                        className="max-h-72 w-full object-contain"
                      />
                    </div>
                  ) : activeReceiptState?.error ? (
                    <p
                      role="alert"
                      className="text-xs text-[var(--destructive)]"
                    >
                      {activeReceiptState.error}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {transaction.reversesTransactionId ||
              transaction.replacesTransactionId ||
              transaction.reversedByTransactionId ||
              transaction.replacedByTransactionId ? (
                <div className="space-y-2 rounded-[14px] border border-white/50 bg-[var(--surface)] p-4 text-xs shadow-[var(--shadow-recessed-sm)]">
                  <div className="flex items-center gap-2 font-semibold text-[var(--foreground)]">
                    <Link2
                      className="size-3.5 text-[var(--primary)]"
                      aria-hidden="true"
                    />
                    <span>Correction &amp; Audit Linkage</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {transaction.reversesTransactionId ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          onSelectRelatedTransaction?.(
                            transaction.reversesTransactionId!
                          )
                        }
                        className="min-h-11 font-mono text-[11px]"
                      >
                        Reverses: {transaction.reversesReferenceCode ?? transaction.reversesTransactionId}
                      </Button>
                    ) : null}
                    {transaction.replacesTransactionId ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          onSelectRelatedTransaction?.(
                            transaction.replacesTransactionId!
                          )
                        }
                        className="min-h-11 font-mono text-[11px]"
                      >
                        Replaces Original: {transaction.replacesReferenceCode ?? transaction.replacesTransactionId}
                      </Button>
                    ) : null}
                    {transaction.reversedByTransactionId ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          onSelectRelatedTransaction?.(
                            transaction.reversedByTransactionId!
                          )
                        }
                        className="min-h-11 font-mono text-[11px]"
                      >
                        Reversed By: {transaction.reversedByReferenceCode ?? transaction.reversedByTransactionId}
                      </Button>
                    ) : null}
                    {transaction.replacedByTransactionId ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          onSelectRelatedTransaction?.(
                            transaction.replacedByTransactionId!
                          )
                        }
                        className="min-h-11 font-mono text-[11px]"
                      >
                        Replaced By: {transaction.replacedByReferenceCode ?? transaction.replacedByTransactionId}
                      </Button>
                    ) : null}
                  </div>
                  {transaction.correctedByAdminName ? (
                    <p className="text-[var(--foreground-secondary)]">
                      Correction Authorized By: {transaction.correctedByAdminName}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <Separator />

              <p className="text-xs text-[var(--muted-foreground)]">
                Read-only counter record. Original entries are preserved
                immutably; Admin corrections create linked audit reversals and
                optional replacements.
              </p>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          {transaction?.canAdminCorrect ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCorrectionOpen(true)}
              className="min-h-11 gap-2"
            >
              <FileEdit className="size-4" aria-hidden="true" />
              <span>Correct Transaction</span>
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
    <AdminCorrectionDialog
      open={correctionOpen}
      onOpenChange={setCorrectionOpen}
      transaction={transaction}
      onCommitted={() => {
        onCorrectionCommitted?.();
        onOpenChange(false);
      }}
    />
    </>
  );
}

