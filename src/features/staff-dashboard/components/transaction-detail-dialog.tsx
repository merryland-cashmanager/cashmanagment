"use client";

import * as React from "react";
import { FileEdit, Image as ImageIcon, Minus, Plus } from "lucide-react";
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
import { StaffCorrectionRequestDialog } from "@/features/corrections/components/staff-correction-request-dialog";
import { formatBusinessDate, formatDateTimeIST } from "@shared/utils/dates";
import { staffWorkspaceService } from "@/services";
import { useSessionStore } from "@/stores";
import { formatReceiptFileSize } from "@/lib/receipt";
import type { AssignedCategorySummary } from "@shared/types/catalog";
import type { StaffSafeTransaction } from "@shared/types/transaction";

export interface TransactionDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isLoading: boolean;
  transaction: StaffSafeTransaction | null;
  error: string | null;
  assignedCategories?: readonly AssignedCategorySummary[];
  onCorrectionSubmitted?: () => void;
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

interface ReceiptPreviewState {
  scopeKey: string;
  objectUrl: string | null;
  error: string | null;
}

export function TransactionDetailDialog({
  open,
  onOpenChange,
  isLoading,
  transaction,
  error,
  assignedCategories = [],
  onCorrectionSubmitted,
}: TransactionDetailDialogProps) {
  const [requestOpen, setRequestOpen] = React.useState(false);
  const sessionUserId = useSessionStore(
    (state) => state.session?.user.id ?? null
  );
  const isCashIn = transaction?.type === "cash_in";
  const attachment = !isCashIn ? transaction?.receiptAttachment : undefined;
  const receiptScopeKey =
    open && transaction && attachment && sessionUserId
      ? `${sessionUserId}:${transaction.id}:${attachment.id}`
      : "";

  const [receiptState, setReceiptState] =
    React.useState<ReceiptPreviewState | null>(null);

  React.useEffect(() => {
    if (!receiptScopeKey || !transaction || !attachment) return;
    let cancelled = false;
    let createdObjectUrl: string | null = null;
    const currentScope = receiptScopeKey;
    const expectedUserId = sessionUserId;

    void staffWorkspaceService
      .getAuthorizedReceiptBlob(transaction.id, transaction.businessDate)
      .then((result) => {
        if (cancelled) return;
        if (useSessionStore.getState().session?.user.id !== expectedUserId) {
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

        createdObjectUrl = URL.createObjectURL(result.data.blob);
        setReceiptState({
          scopeKey: currentScope,
          objectUrl: createdObjectUrl,
          error: null,
        });
      });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [receiptScopeKey, transaction, attachment, sessionUserId]);

  const activeReceiptState =
    receiptScopeKey && receiptState?.scopeKey === receiptScopeKey
      ? receiptState
      : null;
  const isReceiptLoading = Boolean(receiptScopeKey) && !activeReceiptState;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Transaction Details</DialogTitle>
          <DialogDescription>
            Read-only view of your authorized current-day counter entry.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4">
          {isLoading ? (
            <LoadingState label="Verifying transaction access..." rows={3} />
          ) : error ? (
            <ErrorState
              title="Record unavailable"
              description={error}
            />
          ) : transaction ? (
            <div className="space-y-4">
              {/* Amount Summary Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[var(--surface)] p-4 shadow-[var(--shadow-recessed-sm)]">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    aria-hidden="true"
                    className={
                      isCashIn
                        ? "flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[#1F6D47]/12 text-[var(--success)]"
                        : "flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[#B64336]/12 text-[var(--destructive)]"
                    }
                  >
                    {isCashIn ? (
                      <Plus className="size-5" strokeWidth={2.5} />
                    ) : (
                      <Minus className="size-5" strokeWidth={2.5} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={isCashIn ? "success" : "destructive"}>
                        {isCashIn ? "Cash In" : "Expense"}
                      </Badge>
                      {transaction.isProvisionalCategory ? (
                        <Badge variant="warning">Provisional Category</Badge>
                      ) : null}
                      {transaction.isCorrectedReplacement ? (
                        <Badge variant="outline">Corrected Entry</Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">
                      {transaction.categoryName}
                    </p>
                  </div>
                </div>

                <AmountDisplay
                  paise={transaction.amountPaise}
                  tone={isCashIn ? "positive" : "negative"}
                  showPlus={isCashIn}
                  size="lg"
                />
              </div>

              {/* Conditional Authorized Fields */}
              <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface)] px-4 py-1 shadow-[var(--shadow-recessed-sm)]">
                <DetailRow
                  label="Transaction ID"
                  value={
                    <span className="font-mono text-xs">
                      {transaction.referenceCode} ({transaction.id})
                    </span>
                  }
                />
                <DetailRow
                  label="Department"
                  value={transaction.departmentName}
                />
                <DetailRow
                  label="Business Date (IST)"
                  value={formatBusinessDate(transaction.businessDate)}
                />
                <DetailRow
                  label="Recorded At"
                  value={formatDateTimeIST(transaction.createdAt)}
                />

                {isCashIn && transaction.collectionMode ? (
                  <DetailRow
                    label="Collection Mode"
                    value={
                      transaction.collectionMode === "consolidated"
                        ? "Consolidated"
                        : "Individual"
                    }
                  />
                ) : null}

                {isCashIn && transaction.customerName ? (
                  <DetailRow
                    label="Customer / Patient"
                    value={transaction.customerName}
                  />
                ) : null}

                {isCashIn && transaction.consolidatedReference ? (
                  <DetailRow
                    label="Consolidated Reference"
                    value={
                      <span className="font-mono text-xs">
                        {transaction.consolidatedReference}
                      </span>
                    }
                  />
                ) : null}

                {isCashIn && typeof transaction.salesCount === "number" ? (
                  <DetailRow
                    label="Sales Count"
                    value={String(transaction.salesCount)}
                  />
                ) : null}

                {!isCashIn && transaction.purpose ? (
                  <DetailRow label="Purpose" value={transaction.purpose} />
                ) : null}

                {!isCashIn && transaction.recipient ? (
                  <DetailRow label="Recipient" value={transaction.recipient} />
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

              <Separator />

              {transaction.latestCorrectionRequest ? (
                <div className="space-y-1.5 rounded-[14px] border border-white/50 bg-[var(--surface)] p-3.5 text-xs shadow-[var(--shadow-recessed-sm)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--foreground)]">
                      Correction Request ({transaction.latestCorrectionRequest.referenceCode})
                    </span>
                    <Badge
                      variant={
                        transaction.latestCorrectionRequest.status === "pending"
                          ? "warning"
                          : transaction.latestCorrectionRequest.status ===
                              "corrected"
                            ? "success"
                            : "destructive"
                      }
                      className="text-xs"
                    >
                      {transaction.latestCorrectionRequest.status === "pending"
                        ? "Pending Review"
                        : transaction.latestCorrectionRequest.status ===
                            "corrected"
                          ? "Corrected"
                          : "Rejected"}
                    </Badge>
                  </div>
                  <p className="text-[var(--foreground-secondary)]">
                    Reason: {transaction.latestCorrectionRequest.reason}
                  </p>
                  {transaction.latestCorrectionRequest.status === "rejected" &&
                  transaction.latestCorrectionRequest.resolutionReason ? (
                    <p className="text-[var(--destructive)]">
                      Admin Decision:{" "}
                      {transaction.latestCorrectionRequest.resolutionReason}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <p className="text-xs text-[var(--muted-foreground)]">
                Read-only record. Direct editing or deletion is disabled; only
                Owner / Admin can apply audited corrections.
              </p>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          {transaction?.isEligibleForCorrectionRequest &&
          assignedCategories.length > 0 ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRequestOpen(true)}
              className="min-h-11 gap-2"
            >
              <FileEdit className="size-4" aria-hidden="true" />
              <span>Request Correction</span>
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

        <StaffCorrectionRequestDialog
          open={requestOpen}
          onOpenChange={setRequestOpen}
          transaction={transaction}
          assignedCategories={assignedCategories}
          onSubmitted={() => {
            onCorrectionSubmitted?.();
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
