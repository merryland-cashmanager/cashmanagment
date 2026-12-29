"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { AmountDisplay } from "@/components/shared";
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
import { Input } from "@/components/ui/input";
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
import { CORRECTION_LIMITS } from "@shared/utils/limits";
import { formatBusinessDate } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import { catalogService } from "@/services";
import { correctionService } from "@/services/correction-service";
import { buildHandoverSources, type SourcePerson } from "@shared/utils/handover-sources";
import { toast } from "@/stores";
import type { User } from "@shared/types/auth";
import type { Category, Department } from "@shared/types/catalog";
import type { CorrectionImpactPreview, CorrectionRequest } from "@shared/types/correction";
import type { AdminSafeTransaction, CorrectionKind } from "@shared/types/transaction";
import { useErrorToast } from "@/hooks/use-error-toast";

export interface AdminCorrectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: AdminSafeTransaction | null;
  request?: CorrectionRequest | null;
  onCommitted?: () => void;
}

function AdminCorrectionDialogBody({
  transaction,
  request = null,
  onOpenChange,
  onCommitted,
}: {
  transaction: AdminSafeTransaction;
  request?: CorrectionRequest | null;
  onOpenChange: (open: boolean) => void;
  onCommitted?: () => void;
}) {
  const [categories, setCategories] = React.useState<readonly Category[]>([]);
  const [departments, setDepartments] = React.useState<readonly Department[]>([]);
  const [users, setUsers] = React.useState<readonly SourcePerson[]>([]);

  const proposed = request?.proposedChanges;
  const initAmount = proposed?.amountPaise ?? transaction.amountPaise;
  const sc =
    proposed?.salesCount !== undefined
      ? proposed.salesCount
      : transaction.salesCount;

  const [step, setStep] = React.useState<"edit" | "preview">("edit");
  const [kind, setKind] = React.useState<CorrectionKind>(
    request?.kind ?? "reversal_and_replacement"
  );
  const [amountInput, setAmountInput] = React.useState(() =>
    (Math.abs(initAmount) / 100).toFixed(2)
  );
  const [categoryId, setCategoryId] = React.useState(
    proposed?.categoryId ?? transaction.categoryId ?? ""
  );
  const [customerName, setCustomerName] = React.useState(
    proposed?.customerName ?? transaction.customerName ?? ""
  );
  const [consolidatedReference, setConsolidatedReference] = React.useState(
    proposed?.consolidatedReference ?? transaction.consolidatedReference ?? ""
  );
  const [salesCountInput, setSalesCountInput] = React.useState(
    typeof sc === "number" ? String(sc) : ""
  );
  const [purpose, setPurpose] = React.useState(
    proposed?.purpose ?? transaction.purpose ?? ""
  );
  const [recipient, setRecipient] = React.useState(
    proposed?.recipient ?? transaction.recipient ?? ""
  );
  const [handoverSourceKey, setHandoverSourceKey] = React.useState(
    transaction.handoverSourceType === "staff" &&
      transaction.handoverSourceUserId
      ? `staff:${transaction.handoverSourceUserId}`
      : transaction.handoverSourceType === "shared_counter"
        ? "shared_counter"
        : ""
  );
  const [remarks, setRemarks] = React.useState(
    proposed?.remarks ?? transaction.remarks ?? ""
  );
  const [reason, setReason] = React.useState(request?.reason ?? "");

  const [preview, setPreview] = React.useState<CorrectionImpactPreview | null>(
    null
  );
  const [error, setError] = React.useState<string | null>(null);
  useErrorToast("Correction not saved", error);
  const [isPreviewLoading, setIsPreviewLoading] = React.useState(false);
  const [isCommitting, setIsCommitting] = React.useState(false);
  const [idempotencyKey] = React.useState(
    () =>
      `adm_cor_${transaction.id}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}`
  );

  React.useEffect(() => {
    let cancelled = false;
    void catalogService.getCatalogSnapshot().then((res) => {
      if (cancelled || !res.ok) return;
      setCategories(res.data.categories);
      setDepartments(res.data.departments);
      setUsers(res.data.users);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const eligibleCategories = categories.filter(
    (c) =>
      c.active &&
      c.departmentId === transaction.departmentId &&
      (transaction.type === "cash_in" || transaction.type === "expense") &&
      c.allowedTransactionTypes.includes(transaction.type)
  );
  const handoverOptions =
    transaction.type === "handover"
      ? buildHandoverSources(users, departments)
      : [];

  async function handlePreview(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPreviewLoading || isCommitting) return;

    setError(null);
    if (!reason.trim()) {
      setError("Mandatory correction reason is required before previewing.");
      return;
    }

    setIsPreviewLoading(true);
    try {
      const res = await correctionService.previewCorrectionImpact({
        originalTransactionId: transaction.id,
        kind,
        amountInput:
          kind === "reversal_and_replacement" ? amountInput : undefined,
        categoryId:
          kind === "reversal_and_replacement" && categoryId
            ? categoryId
            : undefined,
        customerName:
          kind === "reversal_and_replacement" &&
          transaction.type === "cash_in" &&
          transaction.collectionMode !== "consolidated"
            ? customerName
            : undefined,
        consolidatedReference:
          kind === "reversal_and_replacement" &&
          transaction.type === "cash_in" &&
          transaction.collectionMode === "consolidated"
            ? consolidatedReference
            : undefined,
        salesCountInput:
          kind === "reversal_and_replacement" &&
          transaction.type === "cash_in" &&
          transaction.collectionMode === "consolidated"
            ? salesCountInput
            : undefined,
        purpose:
          kind === "reversal_and_replacement" && transaction.type === "expense"
            ? purpose
            : undefined,
        recipient:
          kind === "reversal_and_replacement" && transaction.type === "expense"
            ? recipient
            : undefined,
        handoverSourceKey:
          kind === "reversal_and_replacement" && transaction.type === "handover"
            ? handoverSourceKey || undefined
            : undefined,
        remarks: kind === "reversal_and_replacement" ? remarks : undefined,
      });

      if (!res.ok) {
        setError(res.error.message);
        return;
      }

      setPreview(res.data);
      setStep("preview");
    } finally {
      setIsPreviewLoading(false);
    }
  }

  async function handleConfirmCommit() {
    if (!preview || isCommitting) return;
    setError(null);
    setIsCommitting(true);
    try {
      const res = await correctionService.commitAdminCorrection({
        originalTransactionId: transaction.id,
        kind,
        amountInput:
          kind === "reversal_and_replacement" ? amountInput : undefined,
        categoryId:
          kind === "reversal_and_replacement" && categoryId
            ? categoryId
            : undefined,
        customerName:
          kind === "reversal_and_replacement" &&
          transaction.type === "cash_in" &&
          transaction.collectionMode !== "consolidated"
            ? customerName
            : undefined,
        consolidatedReference:
          kind === "reversal_and_replacement" &&
          transaction.type === "cash_in" &&
          transaction.collectionMode === "consolidated"
            ? consolidatedReference
            : undefined,
        salesCountInput:
          kind === "reversal_and_replacement" &&
          transaction.type === "cash_in" &&
          transaction.collectionMode === "consolidated"
            ? salesCountInput
            : undefined,
        purpose:
          kind === "reversal_and_replacement" && transaction.type === "expense"
            ? purpose
            : undefined,
        recipient:
          kind === "reversal_and_replacement" && transaction.type === "expense"
            ? recipient
            : undefined,
        handoverSourceKey:
          kind === "reversal_and_replacement" && transaction.type === "handover"
            ? handoverSourceKey || undefined
            : undefined,
        remarks: kind === "reversal_and_replacement" ? remarks : undefined,
        reason: reason.trim(),
        requestId: request?.id,
        reviewRevision: preview.reviewRevision,
        idempotencyKey,
      });

      if (!res.ok) {
        setError(res.error.message);
        return;
      }

      toast({
        title: res.data.wasIdempotentReplay
          ? "Correction already recorded"
          : "Correction committed",
        description: res.data.replacementTransaction
          ? `${res.data.originalTransaction.referenceCode} superseded via ${res.data.reversalTransaction.referenceCode} & ${res.data.replacementTransaction.referenceCode}.`
          : `${res.data.originalTransaction.referenceCode} neutralized via ${res.data.reversalTransaction.referenceCode}.`,
        variant: "success",
      });
      onCommitted?.();
      onOpenChange(false);
    } finally {
      setIsCommitting(false);
    }
  }

  const blockedCommitReason = preview
    ? !preview.isEligible
      ? preview.eligibilityBlockReason
      : preview.historicalImpact?.policyBlocked
        ? preview.historicalImpact.policyBlockReason
        : preview.closingLifecycle === "recount_required"
          ? "A physical cash recount is currently required for this business date. Direct transaction correction remains paused until closing verification completes."
          : preview.closingStatus === "submitted"
            ? "Daily closing is awaiting Admin verification. Direct transaction correction is paused so the submitted physical cash count snapshot is not altered."
          : preview.downstreamBlockReason ? preview.downstreamBlockReason
          : preview.negativeBalanceBlocked
            ? `Correction would result in an invalid negative shared balance (${formatINR(
                preview.projectedDayBalancePaise
              )}).`
            : null
    : null;

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {request
            ? `Review Correction Request (${request.referenceCode})`
            : `Correct Transaction (${transaction.referenceCode})`}
        </DialogTitle>
        <DialogDescription>
          Original record will be preserved immutably; corrections create linked
          audit reversal and optional replacement entries.
        </DialogDescription>
      </DialogHeader>

      {error ? (
        <div
          role="alert"
          className="mt-2 flex items-start gap-2.5 rounded-[12px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-3 text-xs text-[var(--foreground)]"
        >
          <AlertCircle
            className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
            aria-hidden="true"
          />
          <span>{error}</span>
        </div>
      ) : null}

      {step === "edit" ? (
        <form onSubmit={handlePreview} noValidate className="mt-3 space-y-4">
          {request ? (
            <div className="space-y-2 rounded-[14px] border border-[var(--warning)]/35 bg-[var(--warning-soft)] p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--foreground)]">
                  Requested by {request.requestedByName}
                </span>
                <Badge variant="warning" className="text-xs">
                  {request.kind === "reversal_only"
                    ? "Reversal-Only Requested"
                    : "Field Update Requested"}
                </Badge>
              </div>
              <p className="text-[var(--foreground-secondary)]">
                Staff Reason: &ldquo;{request.reason}&rdquo;
              </p>
              <div className="grid gap-2 pt-1 sm:grid-cols-2">
                <div className="rounded-[10px] bg-[var(--surface)]/80 p-2.5">
                  <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                    Original
                  </p>
                  <p className="font-semibold text-[var(--foreground)]">
                    {formatINR(request.originalSnapshot.amountPaise)} ·{" "}
                    {transaction.categoryName}
                  </p>
                  <p className="truncate text-xs text-[var(--foreground-secondary)]">
                    {request.originalSnapshot.customerName ??
                      request.originalSnapshot.purpose ??
                      request.originalSnapshot.consolidatedReference ??
                      "—"}
                  </p>
                </div>
                <div className="rounded-[10px] bg-[var(--surface)]/80 p-2.5">
                  <p className="text-xs font-semibold text-[var(--primary)]">
                    Proposed
                  </p>
                  {request.kind === "reversal_only" ? (
                    <p className="font-semibold text-[var(--destructive)]">
                      Reversal-Only (Net ₹0.00)
                    </p>
                  ) : (
                    <>
                      <p className="font-semibold text-[var(--primary)]">
                        {formatINR(
                          request.proposedChanges.amountPaise ??
                            request.originalSnapshot.amountPaise
                        )}{" "}
                        ·{" "}
                        {request.proposedCategoryName ??
                          transaction.categoryName}
                      </p>
                      <p className="truncate text-xs text-[var(--foreground-secondary)]">
                        {request.proposedChanges.customerName ??
                          request.proposedChanges.purpose ??
                          request.proposedChanges.consolidatedReference ??
                          "—"}
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
              <div>
                <p className="text-xs font-semibold text-[var(--foreground)]">
                  Original: {transaction.categoryName} ({transaction.actorName})
                </p>
                <p className="text-xs text-[var(--foreground-secondary)]">
                  {formatBusinessDate(transaction.businessDate)} ·{" "}
                  {transaction.referenceCode}
                </p>
              </div>
              <AmountDisplay paise={transaction.amountPaise} size="md" />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Correction Strategy</Label>
            <Tabs filter
              value={kind}
              onValueChange={(v) => setKind(v as CorrectionKind)}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="reversal_and_replacement">
                  Reversal &amp; Replacement
                </TabsTrigger>
                <TabsTrigger value="reversal_only">
                  Duplicate Reversal-Only
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {kind === "reversal_and_replacement" ? (
            <div className="space-y-3 rounded-[14px] bg-[var(--surface-subtle)]/50 p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-corr-amount">
                    Corrected Amount (INR)
                  </Label>
                  <Input
                    id="admin-corr-amount"
                    type="text"
                    inputMode="decimal"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="tabular-nums-inr"
                  />
                </div>

                {transaction.type === "cash_in" ||
                transaction.type === "expense" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-corr-category">Category</Label>
                    <Select value={categoryId} onValueChange={setCategoryId}>
                      <SelectTrigger id="admin-corr-category">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {eligibleCategories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.name}
                            {cat.isProvisional ? " (Provisional)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-corr-ho-source">Cash Source</Label>
                    <Select
                      value={handoverSourceKey}
                      onValueChange={setHandoverSourceKey}
                    >
                      <SelectTrigger id="admin-corr-ho-source">
                        <SelectValue placeholder="Keep existing source" />
                      </SelectTrigger>
                      <SelectContent>
                        {handoverOptions.map((opt) => (
                          <SelectItem key={opt.key} value={opt.key}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {transaction.type === "cash_in" &&
              transaction.collectionMode !== "consolidated" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="admin-corr-customer">
                    Customer / Patient Name
                  </Label>
                  <Input
                    id="admin-corr-customer"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </div>
              ) : null}

              {transaction.type === "cash_in" &&
              transaction.collectionMode === "consolidated" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-corr-cons-ref">
                      Consolidated Reference
                    </Label>
                    <Input
                      id="admin-corr-cons-ref"
                      value={consolidatedReference}
                      onChange={(e) =>
                        setConsolidatedReference(e.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-corr-sales-count">Sales Count</Label>
                    <Input
                      id="admin-corr-sales-count"
                      value={salesCountInput}
                      onChange={(e) => setSalesCountInput(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}

              {transaction.type === "expense" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-corr-purpose">Purpose</Label>
                    <Input
                      id="admin-corr-purpose"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-corr-recipient">Recipient</Label>
                    <Input
                      id="admin-corr-recipient"
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="admin-corr-remarks">Remarks</Label>
                <Input
                  id="admin-corr-remarks"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="admin-correction-reason" required>
                Admin Audit Correction Reason
              </Label>
              <span className="text-xs text-[var(--muted-foreground)]">
                {reason.trim().length}/{CORRECTION_LIMITS.REASON_MAX}
              </span>
            </div>
            <Textarea
              id="admin-correction-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={CORRECTION_LIMITS.REASON_MAX}
              placeholder="Document why this correction is authorized..."
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPreviewLoading}
              className="min-h-11 gap-2"
            >
              <span>
                {isPreviewLoading ? "Calculating..." : "Review Impact"}
              </span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </DialogFooter>
        </form>
      ) : preview ? (
        <div className="mt-3 space-y-4">
          <div className="space-y-2.5 rounded-[14px] bg-[var(--surface)] p-4 shadow-[var(--shadow-recessed-sm)]">
            <p className="text-xs font-semibold text-[var(--muted-foreground)]">
              Correction Financial Impact Preview (Read-Only)
            </p>
            <dl className="divide-y divide-[var(--border)]/60 text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-[var(--muted-foreground)]">
                  Linked Reversal Effect
                </dt>
                <dd className="tabular-nums-inr font-semibold">
                  {preview.reversalDeltaPaise >= 0 ? "+" : ""}
                  {formatINR(preview.reversalDeltaPaise)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[var(--muted-foreground)]">
                  Replacement Effect
                </dt>
                <dd className="tabular-nums-inr font-semibold">
                  {preview.replacementDeltaPaise >= 0 ? "+" : ""}
                  {formatINR(preview.replacementDeltaPaise)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="font-semibold text-[var(--foreground)]">
                  Net Shared Balance Impact
                </dt>
                <dd>
                  <AmountDisplay
                    paise={preview.netBalanceDeltaPaise}
                    showPlus={preview.netBalanceDeltaPaise > 0}
                    tone={
                      preview.netBalanceDeltaPaise > 0
                        ? "positive"
                        : preview.netBalanceDeltaPaise < 0
                          ? "negative"
                          : "muted"
                    }
                    size="sm"
                  />
                </dd>
              </div>
              {!preview.historicalImpact ? (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[var(--muted-foreground)]">
                    Shared Balance (Current → Projected)
                  </dt>
                  <dd className="tabular-nums-inr font-semibold text-[var(--foreground)]">
                    {formatINR(preview.currentDayExpectedBalancePaise)} →{" "}
                    {formatINR(preview.projectedDayBalancePaise)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-start justify-between gap-4 py-2">
                <dt className="text-[var(--muted-foreground)]">
                  Category Impact
                </dt>
                <dd className="text-right font-medium text-[var(--foreground)]">
                  {preview.affectedCategorySummary}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2">
                <dt className="text-[var(--muted-foreground)]">Attribution</dt>
                <dd className="text-right font-medium text-[var(--foreground)]">
                  {preview.affectedStaffOrDepartmentSummary}
                </dd>
              </div>
            </dl>
          </div>

          {preview.historicalImpact ? (
            <div
              role="alert"
              className="space-y-2 rounded-[14px] border border-[var(--warning)]/40 bg-[var(--warning-soft)] p-4 text-xs"
            >
              <div className="flex items-center gap-2 font-semibold text-[var(--foreground)]">
                <Lock
                  className="size-4 text-[var(--warning)]"
                  aria-hidden="true"
                />
                <span>
                  Historical Locked-Day Reconciliation Impact (Policy Blocked)
                </span>
              </div>
              <p className="text-[var(--foreground-secondary)]">
                {preview.historicalImpact.policyBlockReason}
              </p>
              <div className="grid gap-2 rounded-[10px] bg-[var(--surface)]/80 p-2.5 sm:grid-cols-2">
                <div>
                  <span className="text-xs uppercase text-[var(--muted-foreground)]">
                    Verified Physical Cash Preserved
                  </span>
                  <p className="font-semibold text-[var(--foreground)]">
                    {preview.historicalImpact
                      .verifiedPhysicalCashPreservedPaise !== null
                      ? formatINR(
                          preview.historicalImpact
                            .verifiedPhysicalCashPreservedPaise
                        )
                      : "—"}
                  </p>
                </div>
                <div>
                  <span className="text-xs uppercase text-[var(--muted-foreground)]">
                    Proposed Accounting Delta
                  </span>
                  <p className="font-semibold text-[var(--foreground)]">
                    {preview.historicalImpact.proposedNetAccountingDeltaPaise >=
                    0
                      ? "+"
                      : ""}
                    {formatINR(
                      preview.historicalImpact.proposedNetAccountingDeltaPaise
                    )}
                  </p>
                </div>
              </div>
              <p className="text-xs text-[var(--foreground-secondary)]">
                Subsequent dates affected — Open:{" "}
                {preview.historicalImpact.subsequentOpenedDates.length},
                Submitted:{" "}
                {preview.historicalImpact.subsequentSubmittedDates.length},
                Locked:{" "}
                {preview.historicalImpact.subsequentLockedDates.length}.
              </p>
            </div>
          ) : blockedCommitReason ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[14px] border border-[var(--destructive)]/35 bg-[var(--destructive-soft)] p-3.5 text-xs text-[var(--foreground)]"
            >
              <ShieldAlert
                className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                aria-hidden="true"
              />
              <span>{blockedCommitReason}</span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--primary)]/30 bg-[#287653]/8 p-3.5 text-xs text-[var(--foreground)]">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-[var(--primary)]"
                aria-hidden="true"
              />
              <span>
                The original transaction will be preserved. This correction will
                create linked audit records and update the effective financial
                ledger.
              </span>
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isCommitting}
              onClick={() => setStep("edit")}
              className="min-h-11"
            >
              Back to Edit
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isCommitting}
              onClick={() => onOpenChange(false)}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isCommitting || Boolean(blockedCommitReason)}
              onClick={() => void handleConfirmCommit()}
              className="min-h-11 gap-2"
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              <span>
                {isCommitting ? "Committing..." : "Confirm Correction"}
              </span>
            </Button>
          </DialogFooter>
        </div>
      ) : null}
    </>
  );
}

export function AdminCorrectionDialog({
  open,
  onOpenChange,
  transaction,
  request = null,
  onCommitted,
}: AdminCorrectionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        {open && transaction ? (
          <AdminCorrectionDialogBody
            key={`${transaction.id}-${request?.id ?? "direct"}`}
            transaction={transaction}
            request={request}
            onOpenChange={onOpenChange}
            onCommitted={onCommitted}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
