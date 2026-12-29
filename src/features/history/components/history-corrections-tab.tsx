"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileEdit,
  RotateCcw,
  XCircle,
} from "lucide-react";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { AdminTransactionDetailDialog } from "@/features/admin-dashboard/components/admin-transaction-detail-dialog";
import { AdminCorrectionDialog } from "@/features/corrections/components/admin-correction-dialog";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import {
  CORRECTION_LIMITS,
  adminDashboardService,
  correctionService,
} from "@/services";
import { DEMO_LEDGER_EVENT, DEMO_LEDGER_STORAGE_KEY, toast } from "@/stores";
import type {
  AdminCorrectionRequestsResult,
  AdminSafeTransaction,
  CorrectionRequest,
  CorrectionRequestStatus,
} from "@/types";
import { useErrorToast } from "@/hooks/use-error-toast";

export interface HistoryCorrectionsTabProps {
  onPendingCountChange?: (count: number) => void;
}

export function HistoryCorrectionsTab({
  onPendingCountChange,
}: HistoryCorrectionsTabProps) {
  const [reloadTick, setReloadTick] = React.useState(0);
  const [settled, setSettled] = React.useState<{
    data: AdminCorrectionRequestsResult | null;
    error: string | null;
  } | null>(null);

  const [statusFilter, setStatusFilter] = React.useState<
    "all" | CorrectionRequestStatus
  >("all");
  const [staffFilter, setStaffFilter] = React.useState("all");
  const [dateFilter, setDateFilter] = React.useState("all");

  // Correction review modal state
  const [reviewRequest, setReviewRequest] =
    React.useState<CorrectionRequest | null>(null);
  const [reviewTx, setReviewTx] = React.useState<AdminSafeTransaction | null>(
    null
  );
  const [reviewOpen, setReviewOpen] = React.useState(false);

  // Reject dialog state
  const [rejectTarget, setRejectTarget] =
    React.useState<CorrectionRequest | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [rejectError, setRejectError] = React.useState<string | null>(null);
  useErrorToast("Request not rejected", rejectError);
  const [isRejecting, setIsRejecting] = React.useState(false);
  const rejectKeyRef = React.useRef("");

  // Transaction detail preview
  const [detailTxId, setDetailTxId] = React.useState<string | null>(null);
  const [detailState, setDetailState] = React.useState<{
    isLoading: boolean;
    transaction: AdminSafeTransaction | null;
    error: string | null;
  }>({ isLoading: false, transaction: null, error: null });

  const triggerReload = React.useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void correctionService.getAdminCorrectionRequests().then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setSettled({ data: null, error: res.error.message });
        return;
      }
      setSettled({ data: res.data, error: null });
      onPendingCountChange?.(res.data.pendingCount);
    });
    return () => {
      cancelled = true;
    };
  }, [reloadTick, onPendingCountChange]);

  const isLoading = !settled;
  const data = settled?.data ?? null;
  const error = settled?.error ?? null;

  React.useEffect(() => {
    function handleUpdate() {
      triggerReload();
    }
    function handleStorage(e: StorageEvent) {
      if (e.key === DEMO_LEDGER_STORAGE_KEY || e.key === null) {
        triggerReload();
      }
    }
    window.addEventListener(DEMO_LEDGER_EVENT, handleUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(DEMO_LEDGER_EVENT, handleUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, [triggerReload]);

  async function openReviewDialog(req: CorrectionRequest) {
    const res = await adminDashboardService.getAuthorizedAdminTransactionDetail(
      req.originalTransactionId
    );
    if (!res.ok) {
      toast({
        title: "Unable to open correction review",
        description: res.error.message,
        variant: "destructive",
      });
      return;
    }
    setReviewRequest(req);
    setReviewTx(res.data);
    setReviewOpen(true);
  }

  function openRejectDialog(req: CorrectionRequest) {
    setRejectTarget(req);
    setRejectReason("");
    setRejectError(null);
    rejectKeyRef.current = `rej_${req.id}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
  }

  async function handleConfirmReject(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rejectTarget || isRejecting) return;

    if (!rejectReason.trim()) {
      setRejectError("Provide a clear reason for rejecting this request.");
      return;
    }

    setRejectError(null);
    setIsRejecting(true);
    try {
      const res = await correctionService.rejectCorrectionRequest({
        requestId: rejectTarget.id,
        reason: rejectReason.trim(),
        idempotencyKey: rejectKeyRef.current,
      });
      if (!res.ok) {
        setRejectError(res.error.message);
        return;
      }
      toast({
        title: "Correction request rejected",
        description: `${res.data.request.referenceCode} marked rejected; balances remain unchanged.`,
        variant: "success",
      });
      setRejectTarget(null);
      triggerReload();
    } finally {
      setIsRejecting(false);
    }
  }

  async function openTxDetail(txId: string) {
    setDetailTxId(txId);
    setDetailState({ isLoading: true, transaction: null, error: null });
    const res =
      await adminDashboardService.getAuthorizedAdminTransactionDetail(txId);
    if (!res.ok) {
      setDetailState({
        isLoading: false,
        transaction: null,
        error: res.error.message,
      });
      return;
    }
    setDetailState({
      isLoading: false,
      transaction: res.data,
      error: null,
    });
  }

  if (isLoading) {
    return <LoadingState label="Loading correction requests..." rows={3} />;
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load correction requests"
        description={error ?? "Could not load Staff correction requests."}
        onRetry={triggerReload}
      />
    );
  }

  const distinctDates = Array.from(
    new Set(data.requests.map((r) => r.businessDate))
  ).sort((a, b) => b.localeCompare(a));

  const filteredRequests = data.requests.filter((req) => {
    if (statusFilter !== "all" && req.status !== statusFilter) return false;
    if (staffFilter !== "all" && req.requestedByUserId !== staffFilter)
      return false;
    if (dateFilter !== "all" && req.businessDate !== dateFilter) return false;
    return true;
  });

  const hasFilters =
    statusFilter !== "all" || staffFilter !== "all" || dateFilter !== "all";

  return (
    <div className="space-y-4">
      {/* Filters */}
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Staff Correction Request Queue
              </h2>
              <Badge
                variant={data.pendingCount > 0 ? "warning" : "neutral"}
                className="text-xs"
              >
                {data.pendingCount} Pending
              </Badge>
            </div>
            {hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setStatusFilter("all");
                  setStaffFilter("all");
                  setDateFilter("all");
                }}
                className="min-h-11 gap-1.5"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Clear Filters</span>
              </Button>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-1">
              <Label>Request Status</Label>
              <Tabs filter
                value={statusFilter}
                onValueChange={(v) =>
                  setStatusFilter(v as "all" | CorrectionRequestStatus)
                }
              >
                <TabsList className="flex-wrap">
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="pending">Pending</TabsTrigger>
                  <TabsTrigger value="corrected">Corrected</TabsTrigger>
                  <TabsTrigger value="rejected">Rejected</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="corr-staff-filter">Staff Member</Label>
              <Select value={staffFilter} onValueChange={setStaffFilter}>
                <SelectTrigger id="corr-staff-filter">
                  <SelectValue placeholder="All Staff" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Staff</SelectItem>
                  {data.staffMembers.map((staff) => (
                    <SelectItem key={staff.id} value={staff.id}>
                      {staff.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="corr-date-filter">Business Date</Label>
              <Select value={dateFilter} onValueChange={setDateFilter}>
                <SelectTrigger id="corr-date-filter">
                  <SelectValue placeholder="All Dates" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Dates</SelectItem>
                  {distinctDates.map((d) => (
                    <SelectItem key={d} value={d}>
                      {formatBusinessDate(d)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Queue list */}
      {filteredRequests.length === 0 ? (
        <EmptyState
          title={
            hasFilters
              ? "No correction requests match these filters"
              : "No pending correction requests"
          }
          description="Requests submitted by Staff for same-day transaction corrections will appear here for Admin review."
        />
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((req) => {
            const proposedAmount =
              req.kind === "reversal_only"
                ? 0
                : req.proposedChanges.amountPaise ??
                  req.originalSnapshot.amountPaise;
            const amountChanged =
              proposedAmount !== req.originalSnapshot.amountPaise;

            return (
              <Card key={req.id}>
                <CardContent className="space-y-3.5 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-xs">
                          {req.referenceCode}
                        </Badge>
                        <Badge
                          variant={
                            req.status === "pending"
                              ? "warning"
                              : req.status === "corrected"
                                ? "success"
                                : "destructive"
                          }
                          className="text-xs capitalize"
                        >
                          {req.status}
                        </Badge>
                        <span className="font-mono text-xs font-semibold text-[var(--foreground)]">
                          Target: {req.originalTransactionRef}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--foreground-secondary)]">
                        Requested by <strong>{req.requestedByName}</strong> ·{" "}
                        {formatBusinessDate(req.businessDate)} ·{" "}
                        {formatDateTimeIST(req.requestedAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          void openTxDetail(req.originalTransactionId)
                        }
                        className="min-h-11 gap-1.5 text-xs"
                      >
                        <Eye className="size-3.5" aria-hidden="true" />
                        <span>View Tx</span>
                      </Button>

                      {req.status === "pending" ? (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => openRejectDialog(req)}
                            className="min-h-11 gap-1.5 text-xs text-[var(--destructive)]"
                          >
                            <XCircle className="size-3.5" aria-hidden="true" />
                            <span>Reject Request</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void openReviewDialog(req)}
                            className="min-h-11 gap-1.5 text-xs"
                          >
                            <FileEdit className="size-3.5" aria-hidden="true" />
                            <span>Review &amp; Correct</span>
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* Side-by-side comparison */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-[14px] bg-[var(--surface)] p-3 text-xs shadow-[var(--shadow-recessed-sm)]">
                      <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                        Original Record
                      </p>
                      <p className="mt-1 tabular-nums-inr text-sm font-semibold text-[var(--foreground)]">
                        {formatINR(req.originalSnapshot.amountPaise)}
                      </p>
                      <p className="mt-0.5 text-[var(--foreground-secondary)]">
                        {req.originalSnapshot.customerName ??
                          req.originalSnapshot.purpose ??
                          req.originalSnapshot.consolidatedReference ??
                          "—"}
                      </p>
                    </div>

                    <div className="rounded-[14px] border border-[var(--primary)]/20 bg-[var(--surface)] p-3 text-xs shadow-[var(--shadow-recessed-sm)]">
                      <p className="text-xs font-semibold text-[var(--primary)]">
                        Proposed Correction (
                        {req.kind === "reversal_only"
                          ? "Reversal-Only"
                          : "Field Replacement"}
                        )
                      </p>
                      <p
                        className={`mt-1 tabular-nums-inr text-sm font-semibold ${
                          amountChanged
                            ? "text-[var(--primary)]"
                            : "text-[var(--foreground)]"
                        }`}
                      >
                        {req.kind === "reversal_only"
                          ? "Reversal-Only (Net ₹0.00)"
                          : formatINR(proposedAmount)}
                      </p>
                      <p className="mt-0.5 text-[var(--foreground-secondary)]">
                        {req.kind === "reversal_only"
                          ? "Neutralize erroneous or duplicate record"
                          : req.proposedChanges.customerName ??
                            req.proposedChanges.purpose ??
                            req.proposedChanges.consolidatedReference ??
                            req.proposedCategoryName ??
                            "—"}
                      </p>
                    </div>
                  </div>

                  <p className="rounded-[12px] bg-[var(--surface-subtle)]/70 px-3 py-2 text-xs text-[var(--foreground)]">
                    <strong>Staff Reason:</strong> {req.reason}
                  </p>

                  {req.status !== "pending" ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--foreground-secondary)]">
                      <CheckCircle2
                        className={`size-3.5 ${
                          req.status === "corrected"
                            ? "text-[var(--success)]"
                            : "text-[var(--destructive)]"
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        Resolved by <strong>{req.resolvedByName ?? "Admin"}</strong>{" "}
                        {req.resolvedAt ? `on ${formatDateTimeIST(req.resolvedAt)}` : ""}
                        {req.resolutionReason
                          ? ` · "${req.resolutionReason}"`
                          : ""}
                      </span>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Reject Request Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open && !isRejecting) setRejectTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Reject Correction Request ({rejectTarget?.referenceCode})
            </DialogTitle>
            <DialogDescription>
              Rejecting leaves the original transaction and all balances
              completely unchanged and records an Admin audit event.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmReject} noValidate className="space-y-4">
            {rejectError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[12px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-3 text-xs"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                  aria-hidden="true"
                />
                <span>{rejectError}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="admin-reject-reason" required>
                  Rejection Reason
                </Label>
                <span className="text-xs text-[var(--muted-foreground)]">
                  {rejectReason.trim().length}/{CORRECTION_LIMITS.REASON_MAX}
                </span>
              </div>
              <Textarea
                id="admin-reject-reason"
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                disabled={isRejecting}
                maxLength={CORRECTION_LIMITS.REASON_MAX}
                placeholder="Explain why this correction request was rejected..."
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={isRejecting}
                onClick={() => setRejectTarget(null)}
                className="min-h-11"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={isRejecting}
                className="min-h-11"
              >
                {isRejecting ? "Rejecting..." : "Confirm Rejection"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AdminCorrectionDialog
        open={reviewOpen}
        onOpenChange={(open) => {
          setReviewOpen(open);
          if (!open) {
            setReviewRequest(null);
            setReviewTx(null);
          }
        }}
        transaction={reviewTx}
        request={reviewRequest}
        onCommitted={triggerReload}
      />

      <AdminTransactionDetailDialog
        open={Boolean(detailTxId)}
        onOpenChange={(open) => {
          if (!open) setDetailTxId(null);
        }}
        isLoading={detailState.isLoading}
        transaction={detailState.transaction}
        error={detailState.error}
        onSelectRelatedTransaction={(id) => void openTxDetail(id)}
        onCorrectionCommitted={triggerReload}
      />
    </div>
  );
}
