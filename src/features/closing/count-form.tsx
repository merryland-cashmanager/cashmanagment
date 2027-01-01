"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { AmountDisplay, Field, Tick } from "@/components/shared";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AmountInput,
  Button,
  Card,
  CardContent,
  Textarea,
} from "@/components/ui";
import { CLOSING_LIMITS } from "@shared/utils/limits";
import { formatINR, formatPaiseAsEditableRupees } from "@shared/utils/money";
import { checkCount } from "./check-count";
import { DifferenceBadge } from "./closing-parts";

export interface Count {
  cashInput: string;
  reason: string;
  /** One per review, so pressing save again after a lost reply never counts twice. */
  idempotencyKey: string;
}

interface CountFormProps {
  title: string;
  description: string;
  expectedPaise: number;
  /** The count being checked, when someone has already counted. */
  submitted?: { paise: number; remarks?: string };
  /** Shown only after an amount is typed, so the count isn't led by it. */
  hideExpected?: boolean;
  /** What the person says is true of the cash itself. */
  tickLabel: string;
  submitLabel: string;
  confirm: { title: string; description: string; label: string };
  /** An extra button beside submit. */
  secondary?: React.ReactNode;
  disabled?: boolean;
  /** Resolves to the problem, or null when it was saved. */
  onSave: (count: Count) => Promise<string | null>;
}

/** Enter the cash in the drawer, explain any difference, and confirm. Used by staff and owner. */
export function CountForm({ title, description, expectedPaise, submitted, hideExpected, tickLabel, submitLabel, confirm, secondary, disabled = false, onSave }: CountFormProps) {
  const [cash, setCash] = React.useState(submitted ? formatPaiseAsEditableRupees(submitted.paise) || "0" : "");
  const [typedReason, setTypedReason] = React.useState<string | null>(null);
  const [ticked, setTicked] = React.useState(false);
  const [tried, setTried] = React.useState(false);
  const [idempotencyKey, setIdempotencyKey] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const saving = React.useRef(false);

  const probe = checkCount({ cash, reason: "", expectedPaise, submittedPaise: submitted?.paise });
  // The reason given with the count still holds while the count is unchanged.
  const reason = typedReason ?? (submitted && probe.countedPaise === submitted.paise ? (submitted.remarks ?? "") : "");
  const { countedPaise, differencePaise, errors } = checkCount({ cash, reason, expectedPaise, submittedPaise: submitted?.paise });
  const showReason = Boolean(probe.errors.reason);

  async function save() {
    if (!idempotencyKey || saving.current) return;
    saving.current = true;
    setBusy(true);
    setProblem(null);
    const failed = await onSave({ cashInput: cash.trim(), reason: showReason ? reason.trim() : "", idempotencyKey });
    saving.current = false;
    setBusy(false);
    if (failed) setProblem(failed);
    else setIdempotencyKey(null);
  }

  return (
    <Card>
      <CardContent className="p-5 sm:p-6">
        <form
          noValidate
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            setTried(true);
            const first = errors.cash ? "count-cash" : errors.reason ? "count-reason" : ticked ? null : "count-ticked";
            if (first) document.getElementById(first)?.focus();
            else {
              setProblem(null);
              setIdempotencyKey(crypto.randomUUID());
            }
          }}
        >
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--foreground)]">{title}</h2>
            <p className="text-sm text-[var(--foreground-secondary)]">{description}</p>
          </div>

          <fieldset disabled={disabled} className="min-w-0 space-y-5">
            <Field id="count-cash" label="Cash counted" required error={tried ? errors.cash : undefined}>
              <AmountInput name="cash" value={cash} onChange={(event) => {
                  setCash(event.target.value);
                  // Another amount is another count.
                  setTicked(false);
                }} />
            </Field>

            {hideExpected && countedPaise === null ? null : (
              <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="text-[var(--foreground-secondary)]">
                  Should be <AmountDisplay paise={expectedPaise} size="sm" className="font-semibold" />
                </p>
                {differencePaise !== null ? <DifferenceBadge paise={differencePaise} /> : null}
              </div>
            )}

            {showReason ? (
              <Field
                id="count-reason"
                counter
                label={differencePaise === 0 ? "Why is your count different?" : "Why doesn't it match?"}
                required
                error={tried ? errors.reason : undefined}
              >
                <Textarea name="reason" rows={2} maxLength={CLOSING_LIMITS.REASON_MAX} value={reason} onChange={(event) => setTypedReason(event.target.value)} />
              </Field>
            ) : null}
            <Tick id="count-ticked" label={tickLabel} checked={ticked} error={tried && !ticked ? "Tick this once it is true." : undefined} onChange={setTicked} />
          </fieldset>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            {secondary}
            <Button type="submit" size="lg" disabled={disabled}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </CardContent>

      <AlertDialog open={idempotencyKey !== null} onOpenChange={(open) => !open && !busy && setIdempotencyKey(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
            <p className="tabular-nums-inr text-3xl font-semibold break-words text-[var(--foreground)]">{formatINR(countedPaise ?? 0)}</p>
            <div>{differencePaise !== null ? <DifferenceBadge paise={differencePaise} /> : null}</div>
            <AlertDialogDescription>{confirm.description}</AlertDialogDescription>
          </AlertDialogHeader>
          {problem ? (
            <p role="alert" className="mt-4 text-sm font-medium break-words text-[var(--destructive)]">
              {problem}
            </p>
          ) : null}
          <AlertDialogFooter>
            <Button variant="secondary" size="lg" disabled={busy} onClick={() => setIdempotencyKey(null)}>
              Go back
            </Button>
            <Button size="lg" disabled={busy} onClick={() => void save()}>
              {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              <span>{busy ? "Saving" : confirm.label}</span>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
