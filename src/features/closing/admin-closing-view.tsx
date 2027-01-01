"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, FileEdit, History, RotateCcw } from "lucide-react";
import { AmountDisplay, CashEquation, Details, ErrorState, Notice, PageHeader, PageSkeleton } from "@/components/shared";
import { Button, Card, CardContent } from "@/components/ui";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { useLiveData } from "@/hooks/use-live-data";
import { closingService } from "@/services";
import { toast } from "@/stores";
import type { AdminClosingRecordView, AdminClosingWorkspaceData } from "@shared/types/closing";
import { formatBusinessDate, formatDateTimeIST } from "@shared/utils/dates";
import { formatINR, parseRupeesToPaise } from "@shared/utils/money";
import { DifferenceBadge, EarlierCounts, LifecycleBadge } from "./closing-parts";
import { CountForm, type Count } from "./count-form";
import { ReopenDialog } from "./reopen-dialog";

/** Whether the owner's amount is not the one that was submitted. */
function checkChanged(cashInput: string, submittedPaise: number): boolean {
  const cash = parseRupeesToPaise(cashInput, { allowZero: true });
  return cash.ok && cash.paise !== submittedPaise;
}

const DAY_NOTE = { open: "Not counted", submitted: "Ready to close", recount_required: "Count again", locked: "Closed" } as const;

function DayPicker({ data, onSelect }: { data: AdminClosingWorkspaceData; onSelect: (date: string) => void }) {
  const { currentBusinessDate: today, selectedBusinessDate: selected, outstandingRecords } = data;
  if (outstandingRecords.length === 0 && selected === today) return null;
  const days = [
    ...outstandingRecords.map((item) => ({ date: item.businessDate, label: formatBusinessDate(item.businessDate), note: DAY_NOTE[item.lifecycle] })),
    { date: today, label: "Today", note: DAY_NOTE[data.operationalStatus.closingLifecycle] },
  ];
  return (
    <section aria-label="Days to close" className="space-y-2.5">
      <h2 className="text-sm font-semibold text-[var(--foreground)]">Days to close, oldest first</h2>
      <div className="flex flex-wrap gap-2.5">
        {days.map((day) => (
          <Button
            key={day.date}
            variant={day.date === selected ? "selected" : "secondary"}
            aria-pressed={day.date === selected}
            onClick={() => onSelect(day.date)}
            className="min-h-14 flex-col items-start gap-0 text-left"
          >
            <span>{day.label}</span>
            <span className="text-xs font-normal text-[var(--foreground-secondary)]">{day.note}</span>
          </Button>
        ))}
      </div>
    </section>
  );
}

function LockedSummary({ record }: { record: AdminClosingRecordView }) {
  const { closing } = record;
  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--foreground)]">This day is closed</h2>
          <p className="text-sm text-[var(--foreground-secondary)]">It can no longer be changed. The next day starts with this cash.</p>
        </div>
        <Details
          rows={[
            ["Final cash", <AmountDisplay key="final" paise={closing.finalClosingBalancePaise ?? 0} size="md" />],
            ["Difference", closing.adjustmentPaise ? <DifferenceBadge paise={closing.adjustmentPaise} /> : "None"],
            ["Reason for the difference", closing.adjustmentReason],
            ["Saved as", closing.adjustmentReferenceCode],
            ["Why the count was changed", closing.verifiedCountOverrideReason === closing.adjustmentReason ? null : closing.verifiedCountOverrideReason],
            ["Closed by", record.verifiedByName],
            ["Closed at", closing.verifiedAt ? formatDateTimeIST(closing.verifiedAt) : null],
          ]}
        />
      </CardContent>
    </Card>
  );
}

export function AdminClosingView() {
  const today = useIstBusinessDate();
  const [picked, setPicked] = React.useState<string | null>(null);
  const [reopening, setReopening] = React.useState(false);
  const date = picked ?? today;
  const { data, error, reload, hold } = useLiveData(`closing:${date}`, () => closingService.getAdminClosingWorkspace(date));

  if (!data) {
    if (!error) return <PageSkeleton kind="form" label="Loading Daily Closing" />;
    return <ErrorState title="Unable to open Daily Closing" description={error} onRetry={() => void reload()} />;
  }

  const record = data.selectedRecord;
  const { closing, lifecycle, counterSnapshot: counter, blockingEarlierDates } = record;
  const day = formatBusinessDate(closing.businessDate);
  const isToday = closing.businessDate === data.currentBusinessDate;
  const expectedPaise = counter.sharedCashBalancePaise;
  const counts = closing.submissionRevisions ?? [];
  const latest = counts.at(-1);
  const waiting = data.pendingCorrectionCount;
  const canLock = blockingEarlierDates.length === 0 && waiting === 0;
  const moved = closing.openingReconciliation;

  /** Closes the day with this count. Returns the problem, or null. */
  async function lock(count: Count, closingId: string, revision: number, countChanged: boolean): Promise<string | null> {
    const result = await closingService.verifyAndLockClosing({
      closingId,
      businessDate: closing.businessDate,
      verifiedCashInput: count.cashInput,
      verifiedDiffersReason: countChanged ? count.reason : undefined,
      adjustmentReason: count.reason || undefined,
      physicalCashVerified: true,
      reviewedExpectedPaise: expectedPaise,
      reviewedRevisionNumber: revision,
      idempotencyKey: `lock_${count.idempotencyKey}`,
    });
    if (!result.ok) return result.error.message;
    toast({
      variant: "success",
      title: `${day} is closed`,
      description: `The next day opens with ${formatINR(result.data.closing.finalClosingBalancePaise ?? 0)}.`,
    });
    return null;
  }

  /** The owner's own count. When nothing stands in the way, the same step closes the day. */
  const countAndLock = (count: Count) =>
    hold(async () => {
      const saved = await closingService.submitDailyClosing({
        targetBusinessDate: closing.businessDate,
        actualCashInput: count.cashInput,
        remarks: count.reason,
        physicalCountConfirmed: true,
        reviewedExpectedPaise: expectedPaise,
        openedBusinessDate: today,
        idempotencyKey: `count_${count.idempotencyKey}`,
      });
      if (!saved.ok) return saved.error.message;
      if (canLock) {
        const problem = await lock(count, saved.data.closing.id, saved.data.closing.currentRevisionNumber ?? 1, false);
        if (problem) toast({ variant: "destructive", title: "Count saved, but the day isn't closed", description: problem });
        return problem;
      }
      toast({ variant: "success", title: `Count saved for ${day}`, description: "The day isn't closed yet." });
      return null;
    });

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 gap-2 text-[var(--foreground-secondary)]">
          <Link href="/admin">
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back</span>
          </Link>
        </Button>
        <LifecycleBadge lifecycle={lifecycle} />
      </div>
      <PageHeader title="Daily Closing" description={isToday ? `Today, ${day}` : day} />

      <DayPicker data={data} onSelect={setPicked} />

      {lifecycle !== "locked" && blockingEarlierDates.length > 0 ? (
        <Notice icon={History} title="An earlier day must be closed first" action={<Button variant="secondary" onClick={() => setPicked(blockingEarlierDates[0])}>Go to {formatBusinessDate(blockingEarlierDates[0])}</Button>}>
          You can count {isToday ? "today" : day} now, and close it after {blockingEarlierDates.map((item) => formatBusinessDate(item)).join(", ")}.
        </Notice>
      ) : null}

      {lifecycle !== "locked" && waiting > 0 ? (
        <Notice
          icon={FileEdit}
          title={waiting === 1 ? "1 correction request is waiting" : `${waiting} correction requests are waiting`}
          action={
            <Button asChild variant="secondary">
              <Link href="/admin/history?tab=corrections">Answer requests</Link>
            </Button>
          }
        >
          Answer before closing. Nothing can be fixed once the day is closed.
        </Notice>
      ) : null}

      {lifecycle === "recount_required" ? (
        closing.status === "submitted" ? (
          <Notice icon={RotateCcw} title="The expected cash changed after the count">
            It was {formatINR(latest?.expectedBalanceSnapshotPaise ?? 0)} when {latest?.submittedByName} counted, and is {formatINR(expectedPaise)} now. Count the cash again.
          </Notice>
        ) : (
          <Notice icon={RotateCcw} title="This day is open again">
            {closing.recountRequest?.reason ? `Reason: ${closing.recountRequest.reason}. ` : ""}Fix the entries first, then count the cash again.
          </Notice>
        )
      ) : null}

      {moved ? (
        <Notice icon={CalendarClock} tone="info" title="The opening cash changed">
          A change on {formatBusinessDate(moved.sourceClosingDate)} moved it from {formatINR(moved.previousOpeningPaise)} to {formatINR(moved.reconciledOpeningPaise)}.
          {moved.reason ? ` Reason: ${moved.reason}` : ""}
        </Notice>
      ) : null}

      <Card>
        <CardContent className="p-5 sm:p-6">
          <CashEquation
            openingPaise={counter.openingBalancePaise}
            cashInPaise={counter.totalCashInPaise}
            expensesPaise={counter.totalExpensesPaise}
            handoversPaise={counter.totalHandoversPaise}
            adjustmentsPaise={counter.totalSignedAdjustmentsPaise}
            totalPaise={lifecycle === "locked" ? (closing.finalClosingBalancePaise ?? expectedPaise) : expectedPaise}
            totalLabel={lifecycle === "locked" ? "Final cash" : "Cash that should be there"}
            notes={{ opening: counter.isProvisionalOpening ? "Until earlier days close" : undefined }}
          />
        </CardContent>
      </Card>

      {lifecycle === "submitted" && latest ? (
        <>
          <Card>
            <CardContent className="space-y-4 p-5 sm:p-6">
              <h2 className="text-base font-semibold text-[var(--foreground)]">{latest.submittedByRole === "admin" ? "Your count" : `Counted by ${latest.submittedByName}`}</h2>
              <Details
                rows={[
                  ["Cash counted", <AmountDisplay key="counted" paise={latest.actualCountedPaise} size="md" />],
                  ["Should have been", <AmountDisplay key="expected" paise={latest.expectedBalanceSnapshotPaise} size="sm" />],
                  ["Difference", <DifferenceBadge key="difference" paise={latest.differencePaise} />],
                  ["Remarks", latest.remarks],
                  ["Counted at", formatDateTimeIST(latest.submittedAt)],
                ]}
              />
              <EarlierCounts counts={counts.slice(0, -1)} />
            </CardContent>
          </Card>
          <CountForm
            key={`${closing.id}:${latest.revisionNumber}`}
            title="Check and close the day"
            description={`Change the amount if you find something else. ${formatBusinessDate(record.nextCarryForwardDate)} opens with it.`}
            expectedPaise={expectedPaise}
            submitted={{ paise: latest.actualCountedPaise, remarks: latest.remarks }}
            tickLabel="I checked this cash myself."
            submitLabel="Close the day"
            disabled={!canLock}
            secondary={
              <Button variant="secondary" size="lg" onClick={() => setReopening(true)}>
                Reopen day
              </Button>
            }
            confirm={{ title: `Close ${day} with this cash?`, description: "Nothing on this day can be changed after that.", label: "Yes, close it" }}
            onSave={(count) => hold(() => lock(count, closing.id, latest.revisionNumber, checkChanged(count.cashInput, latest.actualCountedPaise)))}
          />
        </>
      ) : null}

      {lifecycle === "open" || lifecycle === "recount_required" ? (
        <>
          <CountForm
            key={`${closing.businessDate}:${counts.length}`}
            title={isToday ? "Count the cash" : `Count for ${day}`}
            description={isToday ? "Count everything in the counter." : `Enter the cash that was in the counter at the end of ${day}.`}
            expectedPaise={expectedPaise}
            tickLabel={isToday ? "I counted the cash in the counter." : `This is the cash that was there at the end of ${day}.`}
            submitLabel={canLock ? "Close the day" : "Save count"}
            secondary={
              closing.status === "submitted" ? (
                <Button variant="secondary" size="lg" onClick={() => setReopening(true)}>
                  Reopen day
                </Button>
              ) : undefined
            }
            confirm={
              canLock
                ? { title: `Close ${day} with this cash?`, description: "Nothing on this day can be changed after that.", label: "Yes, close it" }
                : { title: `Save this count for ${day}?`, description: "New entries for this day stop. You can reopen it until it is closed.", label: "Yes, save" }
            }
            onSave={countAndLock}
          />
          {counts.length > 0 ? (
            <Card>
              <CardContent className="p-5 sm:p-6">
                <EarlierCounts counts={counts} />
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      {lifecycle === "locked" ? <LockedSummary record={record} /> : null}
      {reopening ? <ReopenDialog closing={closing} onClose={() => setReopening(false)} /> : null}
    </div>
  );
}
