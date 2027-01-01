"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AmountDisplay, Details, EmptyState, ErrorState, LoadingState, Pager } from "@/components/shared";
import { Button, Card, CardContent, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui";
import { DifferenceBadge, EarlierCounts, LifecycleBadge } from "@/features/closing/closing-parts";
import { useLiveData } from "@/hooks/use-live-data";
import { cn } from "@/lib/utils";
import { historyService } from "@/services";
import type { AdminClosingRecordView } from "@shared/types/closing";
import { formatBusinessDate, formatDateTimeIST } from "@shared/utils/dates";

const isLocked = (record: AdminClosingRecordView) => record.lifecycle === "locked";
const cashOf = ({ closing }: AdminClosingRecordView) => closing.finalClosingBalancePaise ?? closing.expectedClosingPaise;

function ClosingDetails({ record, onClose }: { record: AdminClosingRecordView; onClose: () => void }) {
  const { closing, counterSnapshot: counter } = record;
  const amount = (paise: number) => <AmountDisplay paise={paise} size="sm" />;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{formatBusinessDate(closing.businessDate)}</DialogTitle>
          <DialogDescription className="sr-only">How the cash added up that day</DialogDescription>
          <div>
            <LifecycleBadge lifecycle={record.lifecycle} />
          </div>
        </DialogHeader>
        <div className="mt-4 space-y-5">
          <Details
            rows={[
              ["Opening cash", amount(counter.openingBalancePaise)],
              ["Cash in", amount(counter.totalCashInPaise)],
              ["Expenses", amount(counter.totalExpensesPaise)],
              ["Handovers", amount(counter.totalHandoversPaise)],
              ["Difference", closing.adjustmentPaise ? <DifferenceBadge paise={closing.adjustmentPaise} /> : null],
              [isLocked(record) ? "Final cash" : "Should be there", <AmountDisplay key="cash" paise={cashOf(record)} size="md" />],
              ["Reason for the difference", closing.adjustmentReason],
              ["Saved as", closing.adjustmentReferenceCode],
              ["Closed by", record.verifiedByName],
              ["Closed at", closing.verifiedAt ? formatDateTimeIST(closing.verifiedAt) : null],
            ]}
          />
          <EarlierCounts title="Counts" counts={closing.submissionRevisions ?? []} />
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {isLocked(record) ? null : (
            <Button asChild>
              <Link href="/admin/closing">Go to Closing</Link>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ClosingsTab() {
  const [page, setPage] = React.useState(1);
  const [opened, setOpened] = React.useState<AdminClosingRecordView | null>(null);
  const { data, error, isStale, reload } = useLiveData(`history:closings:${page}`, () => historyService.getAdminDailyClosingHistory(page), { keepPrevious: true });

  if (!data) {
    if (!error) return <LoadingState label="Loading daily closings" rows={4} />;
    return <ErrorState title="Unable to show daily closings" description={error} onRetry={() => void reload()} />;
  }
  if (data.records.length === 0) return <EmptyState title="No days yet" description="Each day shows here once it has an entry or a count." />;
  return (
    <div className={cn("space-y-4 transition-opacity duration-150", isStale && "opacity-60")}>
      <Card>
        <CardContent className="divide-y divide-[var(--hairline)] p-2 sm:p-3">
          {data.records.map((record) => {
            const { closing } = record;
            return (
              <button
                key={closing.businessDate}
                type="button"
                onClick={() => setOpened(record)}
                className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-3 text-left transition-colors duration-150 hover:bg-[var(--surface-subtle)] active:bg-[var(--surface-recessed)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--foreground)]">{formatBusinessDate(closing.businessDate)}</span>
                    <LifecycleBadge lifecycle={record.lifecycle} />
                    {closing.adjustmentPaise ? <DifferenceBadge paise={closing.adjustmentPaise} /> : null}
                  </span>
                  <span className="block truncate text-sm text-[var(--foreground-secondary)]">
                    {record.verifiedByName ? `Closed by ${record.verifiedByName}` : record.submittedByName ? `Counted by ${record.submittedByName}` : "Not counted yet"}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <AmountDisplay paise={cashOf(record)} size="sm" className="font-semibold" />
                  <span className="block text-xs text-[var(--foreground-secondary)]">{isLocked(record) ? "final" : "expected"}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-[var(--muted-foreground)] max-sm:hidden" aria-hidden="true" />
              </button>
            );
          })}
        </CardContent>
      </Card>
      {data.totalPages > 1 ? <Pager page={data.page} totalPages={data.totalPages} totalCount={data.totalMatchedCount} noun="days" onPageChange={setPage} /> : null}
      {opened ? <ClosingDetails record={opened} onClose={() => setOpened(null)} /> : null}
    </div>
  );
}
