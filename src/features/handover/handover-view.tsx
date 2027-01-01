"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarClock, Loader2, Lock, Wallet } from "lucide-react";
import { AmountDisplay, ConfirmActionDialog, EmptyState, ErrorState, Field, FormActions, Notice, PageHeader, PageSkeleton, SectionHeader, Tick } from "@/components/shared";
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
  ChoiceGroup,
  Input,
  Label,
} from "@/components/ui";
import { EntryDialog } from "@/features/transactions/entry-dialog";
import { EntryRow } from "@/features/transactions/entry-row";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { useLiveData } from "@/hooks/use-live-data";
import { handoverService } from "@/services";
import { toast } from "@/stores";
import { formatBusinessDate } from "@shared/utils/dates";
import { SHARED_COUNTER_SOURCE_KEY } from "@shared/utils/handover-sources";
import { HANDOVER_LIMITS } from "@shared/utils/limits";
import { formatINR, formatPaiseAsEditableRupees, parseRupeesToPaise } from "@shared/utils/money";

const QUICK_AMOUNTS = [1_000_00, 5_000_00, 10_000_00];

/** The owner takes cash out of the counter. */
export function HandoverView() {
  const router = useRouter();
  const today = useIstBusinessDate();
  const { data, error: loadError, reload } = useLiveData("handover", () => handoverService.getHandoverWorkspaceData());
  const [amount, setAmount] = React.useState("");
  const [source, setSource] = React.useState(SHARED_COUNTER_SOURCE_KEY as string);
  const [remarks, setRemarks] = React.useState("");
  const [received, setReceived] = React.useState(false);
  const [tried, setTried] = React.useState(false);
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [reviewing, setReviewing] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const [openEntry, setOpenEntry] = React.useState<string | null>(null);
  // One key until a save is confirmed: after a lost reply, pressing save again can't take the cash twice.
  const key = React.useRef("");
  const typed = Boolean(amount.trim() || remarks.trim());

  React.useEffect(() => {
    if (!typed) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [typed]);

  if (!data) {
    if (!loadError) return <PageSkeleton kind="form" label="Loading Cash Handover" />;
    return <ErrorState title="Unable to open Cash Handover" description={loadError} onRetry={() => void reload()} />;
  }

  const available = data.sharedCounter.sharedCashBalancePaise;
  const status = data.operationalStatus.closingStatus;
  const dayChanged = data.businessDate !== today;
  const canRecord = status === "open" && available > 0;
  const parsed = parseRupeesToPaise(amount);
  const paise = parsed.ok ? parsed.paise : 0;

  function changeAmount(next: string) {
    setAmount(next);
    setReceived(false);
    setError("");
    setMessage("");
  }

  function review(event: React.FormEvent) {
    event.preventDefault();
    const problem = !parsed.ok ? parsed.error : paise > available ? `The counter holds only ${formatINR(available)}.` : "";
    setError(problem);
    setTried(true);
    setMessage("");
    if (problem) document.getElementById("handover-amount")?.focus();
    else if (!received) document.getElementById("handover-received")?.focus();
    else setReviewing(true);
  }

  async function save() {
    if (busy || !data) return;
    setBusy(true);
    key.current ||= crypto.randomUUID();
    const result = await handoverService.createHandover({
      reviewedBalancePaise: available,
      amountInput: amount.trim(),
      sourceKey: source,
      remarks: remarks.trim(),
      physicalReceiptConfirmed: true,
      openedBusinessDate: data.businessDate,
      idempotencyKey: key.current,
    });
    setBusy(false);
    setReviewing(false);
    if (!result.ok) {
      // They have been told what happened, so the next one is a new handover.
      if (result.error.code === "duplicate_submission") key.current = "";
      setMessage(result.error.message);
      toast({ variant: "destructive", title: "Handover not saved", description: result.error.message });
      void reload();
      return;
    }
    key.current = "";
    setAmount("");
    setReceived(false);
    setTried(false);
    setRemarks("");
    setSource(SHARED_COUNTER_SOURCE_KEY);
    toast({
      variant: "success",
      title: `Handover saved: ${formatINR(paise)}`,
      description: `${formatINR(result.data.sharedCounter.sharedCashBalancePaise)} is left in the counter.`,
    });
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={() => (typed ? setLeaving(true) : router.push("/admin"))} className="-ml-2 gap-2 text-[var(--foreground-secondary)]">
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Back</span>
        </Button>
        <p className="flex items-center gap-2 rounded-full border border-white/60 bg-[var(--surface)] px-3.5 py-1.5 shadow-[var(--shadow-raised-sm)]">
          <span className="text-xs font-medium text-[var(--foreground-secondary)]">Cash in counter</span>
          <AmountDisplay paise={available} size="sm" className="font-semibold text-[var(--primary)]" />
        </p>
      </div>
      <PageHeader title="Cash Handover" description={`Cash you take from the counter · ${formatBusinessDate(data.businessDate)}`} />

      {dayChanged ? (
        <Notice icon={CalendarClock} title="A new day has started" action={<Button onClick={() => void reload()}>Use the new day</Button>}>
          It is now {formatBusinessDate(today)}. What you typed is kept.
        </Notice>
      ) : status !== "open" ? (
        <Notice
          icon={Lock}
          title={status === "locked" ? "Today is closed" : "Today's cash is already counted"}
          action={
            status === "submitted" ? (
              <Button asChild variant="secondary">
                <Link href="/admin/closing">Go to Closing</Link>
              </Button>
            ) : undefined
          }
        >
          {status === "locked" ? "You can take cash again tomorrow." : "To take cash today, reopen the day in Closing."}
        </Notice>
      ) : available <= 0 ? (
        <Notice icon={Wallet} tone="info" title="The counter is empty">
          There is no cash to take.
        </Notice>
      ) : null}

      {canRecord ? (
        <Card>
          <CardContent className="p-5 sm:p-6">
            <form noValidate onSubmit={review}>
              <fieldset disabled={busy || dayChanged} className="min-w-0 space-y-6">
                <div className="space-y-3">
                  <Field id="handover-amount" label="Amount" required error={error} hint={parsed.ok && paise <= available ? `Leaves ${formatINR(available - paise)} in the counter` : undefined}>
                    <AmountInput name="amount" value={amount} onChange={(event) => changeAmount(event.target.value)} />
                  </Field>
                  <div role="group" aria-label="Quick amounts" className="flex flex-wrap gap-2">
                    <Button variant={paise === available ? "selected" : "secondary"} size="sm" onClick={() => changeAmount(formatPaiseAsEditableRupees(available))}>
                      All of it
                    </Button>
                    {QUICK_AMOUNTS.filter((item) => item < available).map((item) => (
                      <Button key={item} variant={paise === item ? "selected" : "secondary"} size="sm" onClick={() => changeAmount(formatPaiseAsEditableRupees(item))}>
                        {formatINR(item, { fractionDigits: 0 })}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2.5">
                  <Label id="handover-source">Handed over by</Label>
                  <ChoiceGroup aria-labelledby="handover-source" value={source} onValueChange={setSource} choices={data.sourceOptions.map((item) => ({ value: item.key, label: item.label }))} />
                </div>
                <Field id="handover-remarks" label="Remarks (optional)" counter>
                  <Input name="remarks" autoComplete="off" maxLength={HANDOVER_LIMITS.REMARKS_MAX} value={remarks} onChange={(event) => setRemarks(event.target.value)} />
                </Field>
                <Tick id="handover-received" label="I received this cash and counted it." checked={received} error={tried && !received ? "Tick this once you have the cash." : undefined} onChange={setReceived} />
                {message ? (
                  <p role="alert" className="text-sm font-medium break-words text-[var(--destructive)]">
                    {message}
                  </p>
                ) : null}
                <FormActions>
                  <Button type="submit" size="lg" className="only:col-span-2 sm:min-w-48">
                    Save handover
                  </Button>
                </FormActions>
              </fieldset>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <section aria-label="Handovers today" className="space-y-3">
        <SectionHeader title="Taken today" actions={<AmountDisplay paise={data.todayHandoverTotalPaise} />} />
        {data.todayHandovers.length === 0 ? (
          <EmptyState title="Nothing taken today" description="Handovers you save today show here." />
        ) : (
          <Card>
            <CardContent className="divide-y divide-[var(--hairline)] p-2 sm:p-3">
              {data.todayHandovers.map((entry) => (
                <EntryRow key={entry.id} entry={entry} onSelect={setOpenEntry} />
              ))}
            </CardContent>
          </Card>
        )}
      </section>

      <AlertDialog open={reviewing} onOpenChange={(open) => !open && !busy && setReviewing(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Did you receive this cash?</AlertDialogTitle>
            <p className="tabular-nums-inr text-3xl font-semibold break-words text-[var(--foreground)]">{formatINR(paise)}</p>
            <AlertDialogDescription>From {data.sourceOptions.find((item) => item.key === source)?.label}. Count it before you save.</AlertDialogDescription>
          </AlertDialogHeader>
          <p className="tabular-nums-inr mt-4 flex flex-wrap items-center gap-x-1.5 text-sm text-[var(--foreground)]">
            Cash in counter {formatINR(available)}
            <ArrowRight className="size-3.5" aria-label="becomes" />
            <strong className="font-semibold">{formatINR(available - paise)}</strong>
          </p>
          <AlertDialogFooter>
            <Button variant="secondary" size="lg" disabled={busy} onClick={() => setReviewing(false)}>
              Go back
            </Button>
            <Button size="lg" disabled={busy || paise > available} onClick={() => void save()}>
              {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              <span>Yes, I have it</span>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ConfirmActionDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Leave without saving?"
        description="What you typed will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        destructive
        onConfirm={() => router.push("/admin")}
      />
      <EntryDialog id={openEntry} onClose={() => setOpenEntry(null)} />
    </div>
  );
}
