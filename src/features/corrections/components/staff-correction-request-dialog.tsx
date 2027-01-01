"use client";

import * as React from "react";
import { AlertCircle, FileEdit, RefreshCw } from "lucide-react";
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
import { correctionService } from "@/services/correction-service";
import { toast } from "@/stores";
import { CORRECTION_LIMITS } from "@shared/utils/limits";
import type { AssignedCategorySummary } from "@shared/types/catalog";
import type { CorrectionKind, StaffSafeTransaction } from "@shared/types/transaction";
import { useErrorToast } from "@/hooks/use-error-toast";

export interface StaffCorrectionRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: StaffSafeTransaction | null;
  assignedCategories: readonly AssignedCategorySummary[];
  onSubmitted?: () => void;
}

function StaffCorrectionRequestDialogBody({
  transaction,
  assignedCategories,
  onOpenChange,
  onSubmitted,
}: {
  transaction: StaffSafeTransaction;
  assignedCategories: readonly AssignedCategorySummary[];
  onOpenChange: (open: boolean) => void;
  onSubmitted?: () => void;
}) {
  const [kind, setKind] = React.useState<CorrectionKind>(
    "reversal_and_replacement"
  );
  const [amountInput, setAmountInput] = React.useState(() =>
    (transaction.amountPaise / 100).toFixed(2)
  );
  const [categoryId, setCategoryId] = React.useState(transaction.categoryId);
  const [customerName, setCustomerName] = React.useState(
    transaction.customerName ?? ""
  );
  const [consolidatedReference, setConsolidatedReference] = React.useState(
    transaction.consolidatedReference ?? ""
  );
  const [salesCountInput, setSalesCountInput] = React.useState(
    typeof transaction.salesCount === "number"
      ? String(transaction.salesCount)
      : ""
  );
  const [purpose, setPurpose] = React.useState(transaction.purpose ?? "");
  const [recipient, setRecipient] = React.useState(transaction.recipient ?? "");
  const [remarks, setRemarks] = React.useState(transaction.remarks ?? "");
  const [reason, setReason] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  useErrorToast("Request not sent", formError);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [idempotencyKey] = React.useState(
    () =>
      `cr_${transaction.id}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}`
  );

  const eligibleCategories = assignedCategories.filter((cat) =>
    transaction.type === "cash_in" ? cat.canCashIn : cat.canExpense
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    if (!reason.trim()) {
      setFormError("Provide a clear reason for requesting this correction.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await correctionService.createStaffCorrectionRequest({
        transactionId: transaction.id,
        kind,
        amountInput: kind === "reversal_and_replacement" ? amountInput : undefined,
        categoryId: kind === "reversal_and_replacement" ? categoryId : undefined,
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
        remarks: kind === "reversal_and_replacement" ? remarks : undefined,
        reason: reason.trim(),
        openedBusinessDate: transaction.businessDate,
        idempotencyKey,
      });

      if (!result.ok) {
        setFormError(result.error.message);
        return;
      }

      toast({
        title: "Correction request sent",
        description: `${result.data.request.referenceCode} sent for Admin review. Current balances remain unchanged until resolved.`,
        variant: "success",
      });
      onSubmitted?.();
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Request Transaction Correction</DialogTitle>
        <DialogDescription>
          Propose a correction for Owner / Admin review. Submitting a request
          does not alter cash balances or delete the original record.
        </DialogDescription>
      </DialogHeader>

      <div className="mt-2 rounded-[14px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Badge variant="outline" className="font-mono text-xs">
                {transaction.referenceCode}
              </Badge>
              <Badge
                variant={
                  transaction.type === "cash_in" ? "success" : "destructive"
                }
                className="text-xs"
              >
                {transaction.type === "cash_in" ? "Cash In" : "Expense"}
              </Badge>
            </div>
            <p className="text-xs text-[var(--foreground-secondary)]">
              Original: {transaction.categoryName}
              {transaction.customerName
                ? ` · ${transaction.customerName}`
                : transaction.purpose
                  ? ` · ${transaction.purpose}`
                  : transaction.consolidatedReference
                    ? ` · ${transaction.consolidatedReference}`
                    : ""}
            </p>
          </div>
          <AmountDisplay paise={transaction.amountPaise} size="md" />
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-3 space-y-4">
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[12px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-3 text-xs text-[var(--foreground)]"
          >
            <AlertCircle
              className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
              aria-hidden="true"
            />
            <span>{formError}</span>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label>Correction Type</Label>
          <Tabs filter
            value={kind}
            onValueChange={(v) => {
              setKind(v as CorrectionKind);
              setFormError(null);
            }}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger
                value="reversal_and_replacement"
                className="gap-1.5 text-xs"
              >
                <FileEdit className="size-3.5" aria-hidden="true" />
                <span>Edit Details</span>
              </TabsTrigger>
              <TabsTrigger value="reversal_only" className="gap-1.5 text-xs">
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Reverse Duplicate</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {kind === "reversal_only" ? (
            <p className="text-xs text-[var(--foreground-secondary)]">
              Accounting reversal only for erroneous or duplicate entries (not
              for customer refunds).
            </p>
          ) : null}
        </div>

        {kind === "reversal_and_replacement" ? (
          <div className="space-y-3.5 rounded-[14px] border border-white/40 bg-[var(--surface-subtle)]/50 p-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="staff-corr-amount">
                  Proposed Amount (INR)
                </Label>
                <Input
                  id="staff-corr-amount"
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  disabled={isSubmitting}
                  className="tabular-nums-inr"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="staff-corr-category">Category</Label>
                <Select
                  value={categoryId}
                  onValueChange={setCategoryId}
                  disabled={isSubmitting}
                >
                  <SelectTrigger id="staff-corr-category">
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
            </div>

            {transaction.type === "cash_in" &&
            transaction.collectionMode !== "consolidated" ? (
              <div className="space-y-1.5">
                <Label htmlFor="staff-corr-customer">
                  Customer / Patient Name
                </Label>
                <Input
                  id="staff-corr-customer"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  disabled={isSubmitting}
                  maxLength={CORRECTION_LIMITS.CUSTOMER_NAME_MAX}
                />
              </div>
            ) : null}

            {transaction.type === "cash_in" &&
            transaction.collectionMode === "consolidated" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="staff-corr-ref">
                    Consolidated Reference
                  </Label>
                  <Input
                    id="staff-corr-ref"
                    value={consolidatedReference}
                    onChange={(e) => setConsolidatedReference(e.target.value)}
                    disabled={isSubmitting}
                    maxLength={CORRECTION_LIMITS.CONSOLIDATED_REF_MAX}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="staff-corr-sales-count">
                    Sales Count (Optional)
                  </Label>
                  <Input
                    id="staff-corr-sales-count"
                    type="text"
                    inputMode="numeric"
                    value={salesCountInput}
                    onChange={(e) => setSalesCountInput(e.target.value)}
                    disabled={isSubmitting}
                  />
                </div>
              </div>
            ) : null}

            {transaction.type === "expense" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="staff-corr-purpose">Expense Purpose</Label>
                  <Input
                    id="staff-corr-purpose"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    disabled={isSubmitting}
                    maxLength={CORRECTION_LIMITS.PURPOSE_MAX}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="staff-corr-recipient">
                    Recipient (Optional)
                  </Label>
                  <Input
                    id="staff-corr-recipient"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    disabled={isSubmitting}
                    maxLength={CORRECTION_LIMITS.RECIPIENT_MAX}
                  />
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="staff-corr-remarks">Remarks (Optional)</Label>
              <Input
                id="staff-corr-remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                disabled={isSubmitting}
                maxLength={CORRECTION_LIMITS.REMARKS_MAX}
              />
            </div>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="staff-correction-reason" required>
              Reason for Correction
            </Label>
            <span className="text-xs text-[var(--muted-foreground)]">
              {reason.trim().length}/{CORRECTION_LIMITS.REASON_MAX}
            </span>
          </div>
          <Textarea
            id="staff-correction-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={isSubmitting}
            maxLength={CORRECTION_LIMITS.REASON_MAX}
            placeholder="Explain why this entry requires correction..."
          />
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
            className="min-h-11"
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting} className="min-h-11">
            {isSubmitting ? "Submitting..." : "Submit Request"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function StaffCorrectionRequestDialog({
  open,
  onOpenChange,
  transaction,
  assignedCategories,
  onSubmitted,
}: StaffCorrectionRequestDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {open && transaction ? (
          <StaffCorrectionRequestDialogBody
            key={transaction.id}
            transaction={transaction}
            assignedCategories={assignedCategories}
            onOpenChange={onOpenChange}
            onSubmitted={onSubmitted}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
