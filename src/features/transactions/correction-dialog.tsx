"use client";

import * as React from "react";
import { ArrowRight, Loader2, TriangleAlert } from "lucide-react";
import { Field } from "@/components/shared";
import {
  AmountInput,
  Button,
  ChoiceGroup,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@/components/ui";
import { useErrorToast } from "@/hooks/use-error-toast";
import { correctionService, entryService, handoverService } from "@/services";
import { toast } from "@/stores";
import type { CorrectionImpactPreview, CorrectionRequest } from "@shared/types/correction";
import { formatBusinessDate } from "@shared/utils/dates";
import { CORRECTION_LIMITS, LARGE_AMOUNT_PAISE } from "@shared/utils/limits";
import { formatINR, parseRupeesToPaise } from "@shared/utils/money";
import type { Entry } from "./entry-meta";

interface Draft {
  cancel: boolean;
  amount: string;
  categoryId: string;
  customer: string;
  reference: string;
  count: string;
  purpose: string;
  recipient: string;
  source: string;
  remarks: string;
  reason: string;
}

interface Option {
  value: string;
  label: string;
}

/** Starts from the entry, with what staff asked for filled in. */
function startingDraft(entry: Entry, request?: CorrectionRequest): Draft {
  const asked = request?.proposedChanges;
  const owner = "actorName" in entry ? entry : null;
  return {
    cancel: request?.kind === "reversal_only",
    amount: ((asked?.amountPaise ?? entry.amountPaise) / 100).toFixed(2),
    categoryId: asked?.categoryId ?? entry.categoryId ?? "",
    customer: asked?.customerName ?? entry.customerName ?? "",
    reference: asked?.consolidatedReference ?? entry.consolidatedReference ?? "",
    count: String(asked?.salesCount ?? entry.salesCount ?? ""),
    purpose: asked?.purpose ?? entry.purpose ?? "",
    recipient: asked?.recipient ?? entry.recipient ?? "",
    source: owner?.handoverSourceType === "staff" ? `staff:${owner.handoverSourceUserId}` : (owner?.handoverSourceType ?? ""),
    remarks: asked?.remarks ?? entry.remarks ?? "",
    reason: request?.reason ?? "",
  };
}

/** Only the fields that belong to this kind of entry are sent. */
function changesOf(entry: Entry, draft: Draft) {
  if (draft.cancel) return { kind: "reversal_only" as const };
  const batch = entry.type === "cash_in" && entry.collectionMode === "consolidated";
  return {
    kind: "reversal_and_replacement" as const,
    amountInput: draft.amount,
    categoryId: entry.type === "handover" ? undefined : draft.categoryId || undefined,
    customerName: entry.type === "cash_in" && !batch ? draft.customer : undefined,
    consolidatedReference: batch ? draft.reference : undefined,
    salesCountInput: batch ? draft.count : undefined,
    purpose: entry.type === "expense" ? draft.purpose : undefined,
    recipient: entry.type === "expense" ? draft.recipient : undefined,
    remarks: draft.remarks,
  };
}

/** The categories, or for a handover the people, this entry can be moved to. Always includes where it is now. */
function useTargets(entry: Entry): readonly Option[] {
  const [targets, setTargets] = React.useState<readonly Option[]>([]);
  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      if (entry.type === "handover") {
        const result = await handoverService.getHandoverWorkspaceData();
        if (!cancelled && result.ok) setTargets(result.data.sourceOptions.map((item) => ({ value: item.key, label: item.label })));
        return;
      }
      const result = await entryService.getOptions();
      if (cancelled || !result.ok) return;
      const type = entry.type === "expense" ? "expense" : "cash_in";
      setTargets(
        result.data.categories
          .filter((item) => item.departmentId === entry.departmentId && item.allowedTransactionTypes.includes(type))
          .map((item) => ({ value: item.id, label: item.name }))
      );
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [entry]);
  const current = entry.type === "handover" ? null : { value: entry.categoryId ?? "", label: entry.categoryName };
  return current && !targets.some((item) => item.value === current.value) ? [current, ...targets] : targets;
}

function Picker({ value, onChange, options, ...aria }: { value: string; onChange: (value: string) => void; options: readonly Option[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger {...aria}>
        <SelectValue placeholder="Choose" />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Why the fix can't be saved right now. */
function blockOf(preview: CorrectionImpactPreview): string | null {
  if (!preview.isEligible) return preview.eligibilityBlockReason;
  if (preview.historicalImpact?.policyBlocked) return "This day is closed, so its entries can no longer be changed.";
  if (preview.closingStatus === "submitted") return "The cash for this day is already counted. Reopen the day in Closing, then fix the entry.";
  if (preview.downstreamBlockReason) return preview.downstreamBlockReason;
  if (preview.negativeBalanceBlocked) return `There isn't enough cash: the counter would hold ${formatINR(preview.projectedDayBalancePaise)}.`;
  return null;
}

interface CorrectionDialogProps {
  entry: Entry;
  request?: CorrectionRequest;
  onBack: () => void;
  onDone: () => void;
}

/** Fix or cancel an entry. The owner sees the effect and saves; staff send it to the owner. Goes inside a dialog. */
export function CorrectionDialog({ entry, request, onBack, onDone }: CorrectionDialogProps) {
  const isOwner = "actorName" in entry;
  const targets = useTargets(entry);
  const [draft, setDraft] = React.useState(() => startingDraft(entry, request));
  const [preview, setPreview] = React.useState<CorrectionImpactPreview | null>(null);
  const [reasonMissing, setReasonMissing] = React.useState(false);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  useErrorToast(isOwner ? "Fix not saved" : "Request not sent", error);

  const change = (next: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...next }));
    setError("");
  };
  const text = (field: Exclude<keyof Draft, "cancel">) => ({
    value: draft[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change({ [field]: event.target.value }),
  });

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    await task();
    setBusy(false);
  }

  const fix = { ...changesOf(entry, draft), handoverSourceKey: entry.type === "handover" && !draft.cancel ? draft.source || undefined : undefined };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.reason.trim()) {
      setReasonMissing(true);
      document.getElementById("fix-reason")?.focus();
      return;
    }
    void run(async () => {
      if (isOwner) {
        const result = await correctionService.previewCorrectionImpact({ originalTransactionId: entry.id, ...fix });
        if (result.ok) setPreview(result.data);
        else setError(result.error.message);
        return;
      }
      const result = await correctionService.createStaffCorrectionRequest({
        ...changesOf(entry, draft),
        transactionId: entry.id,
        reason: draft.reason.trim(),
        openedBusinessDate: entry.businessDate,
        idempotencyKey,
      });
      if (!result.ok) return setError(result.error.message);
      toast({ variant: "success", title: "Sent to the owner", description: "Nothing changes until the owner answers." });
      onDone();
    });
  }

  const save = () =>
    void run(async () => {
      if (!preview) return;
      const result = await correctionService.commitAdminCorrection({
        ...fix,
        originalTransactionId: entry.id,
        reason: draft.reason.trim(),
        requestId: request?.id,
        reviewRevision: preview.reviewRevision,
        idempotencyKey,
      });
      if (!result.ok) {
        setError(result.error.message);
        if (result.error.code === "conflict") setPreview(null);
        return;
      }
      const fixed = result.data.replacementTransaction;
      toast({
        variant: "success",
        title: fixed ? "Entry fixed" : "Entry cancelled",
        description: fixed ? `${entry.referenceCode} is replaced by ${fixed.referenceCode}.` : `${entry.referenceCode} no longer counts.`,
      });
      onDone();
    });

  const problem = error ? (
    <p role="alert" className="text-sm font-medium break-words text-[var(--destructive)]">
      {error}
    </p>
  ) : null;

  if (preview) {
    const blocked = blockOf(preview);
    const amount = parseRupeesToPaise(draft.amount);
    return (
      <>
        <DialogHeader>
          <DialogTitle>{draft.cancel ? "Cancel this entry?" : "Save this fix?"}</DialogTitle>
          <DialogDescription>
            {entry.referenceCode} · {formatBusinessDate(entry.businessDate)}
          </DialogDescription>
        </DialogHeader>
        <div className="tabular-nums-inr mt-4 space-y-3 text-sm text-[var(--foreground)]">
          <p className="break-words">{preview.affectedCategorySummary}</p>
          <p className="flex flex-wrap items-center gap-x-1.5">
            Cash in counter {formatINR(preview.currentDayExpectedBalancePaise)}
            <ArrowRight className="size-3.5" aria-label="becomes" />
            <strong className="text-base font-semibold">{formatINR(preview.projectedDayBalancePaise)}</strong>
          </p>
          {!draft.cancel && amount.ok && amount.paise >= LARGE_AMOUNT_PAISE ? (
            <p className="flex items-start gap-2.5 rounded-[14px] bg-[var(--warning-soft)] p-3.5">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
              {formatINR(amount.paise)} is a large amount. Check there is no extra zero.
            </p>
          ) : null}
          {blocked ? (
            <p role="alert" className="font-medium text-[var(--destructive)]">
              {blocked}
            </p>
          ) : (
            <p className="text-[var(--foreground-secondary)]">The first entry stays in History, marked as {draft.cancel ? "cancelled" : "replaced"}.</p>
          )}
          {problem}
        </div>
        <DialogFooter>
          <Button variant="secondary" size="lg" disabled={busy} onClick={() => setPreview(null)}>
            Go back
          </Button>
          <Button size="lg" disabled={busy || blocked !== null} onClick={save}>
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            <span>{draft.cancel ? "Yes, cancel it" : "Yes, save"}</span>
          </Button>
        </DialogFooter>
      </>
    );
  }

  const batch = entry.type === "cash_in" && entry.collectionMode === "consolidated";
  return (
    <>
      <DialogHeader>
        <DialogTitle>{isOwner ? "Fix this entry" : "Ask for a fix"}</DialogTitle>
        <DialogDescription>
          {entry.referenceCode} · {formatINR(entry.amountPaise)}
          {request ? ` · asked by ${request.requestedByName}` : ""}
        </DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={submit} className="mt-4">
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <ChoiceGroup
            aria-label="What is needed"
            value={draft.cancel ? "cancel" : "change"}
            onValueChange={(next) => change({ cancel: next === "cancel" })}
            choices={[
              { value: "change", label: "Change details" },
              { value: "cancel", label: "Cancel the entry", note: "Entered twice or by mistake" },
            ]}
          />
          {draft.cancel ? null : (
            <>
              <Field id="fix-amount" label="Amount" required>
                <AmountInput {...text("amount")} />
              </Field>
              {entry.type === "handover" ? (
                <Field id="fix-source" label="Handed over by">
                  <Picker value={draft.source} onChange={(source) => change({ source })} options={targets} />
                </Field>
              ) : (
                <Field id="fix-category" label="Category" required>
                  <Picker value={draft.categoryId} onChange={(categoryId) => change({ categoryId })} options={targets} />
                </Field>
              )}
              {entry.type === "cash_in" && !batch ? (
                <Field id="fix-customer" label="Customer or patient name" required>
                  <Input autoComplete="off" maxLength={CORRECTION_LIMITS.CUSTOMER_NAME_MAX} {...text("customer")} />
                </Field>
              ) : null}
              {batch ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="fix-reference" label="Batch reference" required>
                    <Input autoComplete="off" maxLength={CORRECTION_LIMITS.CONSOLIDATED_REF_MAX} {...text("reference")} />
                  </Field>
                  <Field id="fix-count" label="Number of sales">
                    <Input inputMode="numeric" autoComplete="off" maxLength={6} {...text("count")} />
                  </Field>
                </div>
              ) : null}
              {entry.type === "expense" ? (
                <>
                  <Field id="fix-purpose" label="Spent on" required>
                    <Input autoComplete="off" maxLength={CORRECTION_LIMITS.PURPOSE_MAX} {...text("purpose")} />
                  </Field>
                  <Field id="fix-recipient" label="Paid to">
                    <Input autoComplete="off" maxLength={CORRECTION_LIMITS.RECIPIENT_MAX} {...text("recipient")} />
                  </Field>
                </>
              ) : null}
              <Field id="fix-remarks" label="Remarks" counter>
                <Input autoComplete="off" maxLength={CORRECTION_LIMITS.REMARKS_MAX} {...text("remarks")} />
              </Field>
            </>
          )}
          <Field id="fix-reason" label="What was wrong?" counter required error={reasonMissing && !draft.reason.trim() ? "Say what was wrong." : undefined}>
            <Textarea rows={2} maxLength={CORRECTION_LIMITS.REASON_MAX} {...text("reason")} />
          </Field>
          {problem}
        </fieldset>
        <DialogFooter>
          <Button variant="secondary" size="lg" disabled={busy} onClick={onBack}>
            Go back
          </Button>
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            <span>{isOwner ? "Check the effect" : "Send to owner"}</span>
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
