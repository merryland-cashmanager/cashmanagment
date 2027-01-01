"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, FileEdit, Lock, RotateCcw } from "lucide-react";
import { AmountDisplay, Details, ErrorState, Notice, PageHeader, PageSkeleton } from "@/components/shared";
import { Button, Card, CardContent } from "@/components/ui";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { useLiveData } from "@/hooks/use-live-data";
import { closingService } from "@/services";
import { toast } from "@/stores";
import { formatBusinessDate, formatDateTimeIST } from "@shared/utils/dates";
import { DifferenceBadge, LifecycleBadge } from "./closing-parts";
import { CountForm, type Count } from "./count-form";

/** Staff count today's cash once, then the owner checks it. */
export function StaffClosingView() {
  const today = useIstBusinessDate();
  const { data, error, reload, hold } = useLiveData("closing:staff", () => closingService.getStaffClosingWorkspace());

  if (!data) {
    if (!error) return <PageSkeleton kind="form" label="Loading Daily Closing" />;
    return <ErrorState title="Unable to open Daily Closing" description={error} onRetry={() => void reload()} />;
  }

  const { closingLifecycle: lifecycle, currentSubmission: count, finalSummary, pendingCorrectionCount: waiting } = data;
  const expectedPaise = data.sharedCounter.sharedCashBalancePaise;
  const canCount = lifecycle === "open" || lifecycle === "recount_required";
  const dayChanged = data.businessDate !== today;

  const save = (input: Count) =>
    hold(async () => {
      const result = await closingService.submitDailyClosing({
        actualCashInput: input.cashInput,
        remarks: input.reason,
        physicalCountConfirmed: true,
        reviewedExpectedPaise: expectedPaise,
        openedBusinessDate: data.businessDate,
        idempotencyKey: input.idempotencyKey,
      });
      if (!result.ok) return result.error.message;
      toast({ variant: "success", title: "Count saved", description: "The owner will check it and close the day." });
      return null;
    });

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 gap-2 text-[var(--foreground-secondary)]">
          <Link href="/staff">
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back</span>
          </Link>
        </Button>
        <LifecycleBadge lifecycle={lifecycle} />
      </div>
      <PageHeader title="Daily Closing" description={`Today, ${formatBusinessDate(data.businessDate)}`} />

      {dayChanged ? (
        <Notice icon={CalendarClock} title="A new day has started" action={<Button onClick={() => void reload()}>Use the new day</Button>}>
          It is now {formatBusinessDate(today)}. Only the owner can count {formatBusinessDate(data.businessDate)}.
        </Notice>
      ) : null}
      {lifecycle === "recount_required" ? (
        <Notice icon={RotateCcw} title="Count the cash again">
          {data.recountRequest?.reason}
        </Notice>
      ) : null}
      {canCount && waiting > 0 ? (
        <Notice icon={FileEdit} title={waiting === 1 ? "1 correction request is waiting" : `${waiting} correction requests are waiting`}>
          Ask the owner to answer before you count. A fix may change how much cash should be there.
        </Notice>
      ) : null}

      {canCount ? (
        <CountForm
          key={`${data.businessDate}:${data.submissionCount}`}
          title="Count the cash"
          description="Count everything in the counter. Enter 0 if it was all handed over."
          expectedPaise={expectedPaise}
          hideExpected
          disabled={dayChanged}
          tickLabel="I counted the cash in the counter."
          submitLabel="Save count"
          confirm={{ title: "Save this count?", description: "No more entries can be added today unless the owner reopens the day.", label: "Yes, save" }}
          onSave={save}
        />
      ) : null}

      {lifecycle === "submitted" && count ? (
        <Card>
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--foreground)]">Today is counted</h2>
              <p className="text-sm text-[var(--foreground-secondary)]">The owner will check it and close the day. Ask the owner to reopen it if something is missing.</p>
            </div>
            <Details
              rows={[
                ["Cash counted", <AmountDisplay key="counted" paise={count.actualCountedPaise} size="md" />],
                ["Should have been", <AmountDisplay key="expected" paise={count.expectedBalanceSnapshotPaise} size="sm" />],
                ["Difference", <DifferenceBadge key="difference" paise={count.differencePaise} />],
                ["Remarks", count.remarks],
                ["Counted by", count.submittedByName],
                ["Counted at", formatDateTimeIST(count.submittedAt)],
              ]}
            />
          </CardContent>
        </Card>
      ) : null}

      {lifecycle === "locked" && finalSummary ? (
        <>
          <Notice icon={Lock} tone="success" title="Today is closed">
            New entries start tomorrow.
          </Notice>
          <Card>
            <CardContent className="p-3 sm:p-4">
          <Details
            rows={[
              ["Final cash", <AmountDisplay key="final" paise={finalSummary.finalClosingBalancePaise} size="md" />],
              ["Closed at", finalSummary.verifiedAt ? formatDateTimeIST(finalSummary.verifiedAt) : null],
            ]}
          />
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
