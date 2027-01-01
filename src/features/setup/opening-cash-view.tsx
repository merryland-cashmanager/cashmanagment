"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { Field, PageHeader } from "@/components/shared";
import { AmountInput, Button, Card, CardContent, Checkbox, DatePicker } from "@/components/ui";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { setupService } from "@/services";
import { toast } from "@/stores";
import { formatBusinessDate } from "@shared/utils/dates";
import { formatINR, parseRupeesToPaise } from "@shared/utils/money";

/** Shown to the owner once, before anything can be recorded. */
export function OpeningCashView() {
  const today = useIstBusinessDate();
  const [amount, setAmount] = React.useState("");
  const [pickedDate, setPickedDate] = React.useState("");
  const [confirmed, setConfirmed] = React.useState(false);
  const [errors, setErrors] = React.useState<{ amount?: string; date?: string; confirmed?: string; save?: string }>({});
  const [busy, setBusy] = React.useState(false);
  const openingDate = pickedDate || today;
  const cash = parseRupeesToPaise(amount, { allowZero: true });

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = {
      amount: cash.ok ? undefined : cash.error,
      date: openingDate > today ? "The first day can't be in the future." : undefined,
      confirmed: confirmed ? undefined : "Tick this once you have counted.",
    };
    setErrors(found);
    if (found.amount) document.getElementById("opening-amount")?.focus();
    if (found.amount || found.date || found.confirmed) return;
    setBusy(true);
    const result = await setupService.setOpeningCash({ openingDate, amountInput: amount.trim(), confirmed: true });
    setBusy(false);
    if (!result.ok) return setErrors({ save: result.error.message });
    toast({ variant: "success", title: "CashTrack is ready", description: "Next, add your staff." });
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-6">
      <PageHeader title="How much cash is in the counter?" description="Count it before you start. Everything CashTrack adds up begins from this amount." />
      <Card>
        <CardContent className="p-5 sm:p-6">
          <form noValidate onSubmit={(event) => void save(event)}>
            <fieldset disabled={busy} className="min-w-0 space-y-5">
              <Field id="opening-amount" label="Cash in the counter" required error={errors.amount} hint={cash.ok ? formatINR(cash.paise) : "Use 0 if it is empty."}>
                <AmountInput name="amount" value={amount} onChange={(event) => setAmount(event.target.value)} />
              </Field>
              <Field id="opening-date" label="First day" required error={errors.date} hint={`At the start of ${formatBusinessDate(openingDate)}, before any cash moves.`}>
                <DatePicker id="opening-date" max={today} value={openingDate} onValueChange={setPickedDate} />
              </Field>
              <div className="space-y-2">
                <label htmlFor="opening-confirmed" className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-[var(--foreground)]">
                  <Checkbox id="opening-confirmed" checked={confirmed} aria-invalid={Boolean(errors.confirmed)} onCheckedChange={(next) => setConfirmed(next === true)} />I counted it. This can&apos;t be changed later.
                </label>
                {errors.confirmed ? (
                  <p role="alert" className="text-xs font-medium text-[var(--destructive)]">
                    {errors.confirmed}
                  </p>
                ) : null}
              </div>
              {errors.save ? (
                <p role="alert" className="text-sm font-medium text-[var(--destructive)]">
                  {errors.save}
                </p>
              ) : null}
              <Button type="submit" size="lg" className="w-full">
                {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                <span>Start using CashTrack</span>
              </Button>
            </fieldset>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
