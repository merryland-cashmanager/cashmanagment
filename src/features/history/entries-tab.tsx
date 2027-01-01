"use client";

import * as React from "react";
import { AmountDisplay, EmptyState, ErrorState, FilterPanel, Pager, Pick, SkeletonRows } from "@/components/shared";
import { Button, Card, CardContent, Tabs, TabsList, TabsTrigger } from "@/components/ui";
import { EntryDialog } from "@/features/transactions/entry-dialog";
import { EntryRow } from "@/features/transactions/entry-row";
import { EntryTable } from "@/features/transactions/entry-table";
import { useDebounced } from "@/hooks/use-debounced";
import { useLiveData } from "@/hooks/use-live-data";
import { cn } from "@/lib/utils";
import { historyService } from "@/services";
import type { HistoryCorrectionStatusFilter, HistoryTransactionTypeFilter } from "@shared/types/history";
import { formatBusinessDate } from "@shared/utils/dates";
import { DateFilter, LAST_WEEK, isRangeReady } from "./date-filter";
import { groupByDay } from "./group-by-day";

const START = { ...LAST_WEEK, typeFilter: "all" as HistoryTransactionTypeFilter, departmentId: "all", categoryId: "all", actorUserId: "all", correctionStatus: "all" as HistoryCorrectionStatusFilter, searchQuery: "", page: 1 };

const TYPES: readonly (readonly [HistoryTransactionTypeFilter, string])[] = [
  ["all", "All"],
  ["cash_in", "Cash In"],
  ["expense", "Expenses"],
  ["handover", "Handovers"],
  ["adjustment", "Count differences"],
  ["correction_related", "Fixed or cancelled"],
];

const FIXES: readonly { id: HistoryCorrectionStatusFilter; name: string }[] = [
  { id: "effective", name: "Only entries that count" },
  { id: "corrected", name: "Fixed, before and after" },
  { id: "superseded", name: "Replaced or cancelled" },
  { id: "reversed", name: "Cancels another entry" },
  { id: "pending_request", name: "Fix requested" },
];

export function EntriesTab() {
  const [filter, setFilter] = React.useState(START);
  const asked = useDebounced(filter);
  const ready = isRangeReady(asked);
  const [openEntry, setOpenEntry] = React.useState<string | null>(null);
  const { data, error, isStale, reload } = useLiveData(
    `history:entries:${JSON.stringify(ready ? asked : LAST_WEEK)}`,
    () => historyService.getAdminHistoryTransactions({ ...(ready ? asked : START), pageSize: 20 }),
    { keepPrevious: true }
  );
  const change = (next: Partial<typeof START>) => setFilter((current) => ({ ...current, page: 1, ...next }));
  const clear = () => setFilter(START);
  const totals = data?.effectiveSummary;
  const cancelled = totals ? totals.rawAuditCount - totals.effectiveCount : 0;

  return (
    <div className="space-y-5">
      <FilterPanel
        searchId="history-search"
        searchLabel="Search entries"
        searchPlaceholder="Search"
        searchValue={filter.searchQuery}
        onSearchChange={(searchQuery) => change({ searchQuery })}
        activeCount={[filter.typeFilter, filter.departmentId, filter.categoryId, filter.actorUserId, filter.correctionStatus].filter((value) => value !== "all").length + (filter.datePreset === "last_7_days" ? 0 : 1)}
        summary={
          data && totals
            ? `${formatBusinessDate(data.resolvedFromDate)} to ${formatBusinessDate(data.resolvedToDate)} · ${totals.effectiveCount} entries${cancelled > 0 ? `, and ${cancelled} that no longer count` : ""}`
            : "Loading"
        }
        onClear={clear}
      >
        <DateFilter id="history" value={filter} onChange={change} />
        <Tabs filter value={filter.typeFilter} onValueChange={(type) => change({ typeFilter: type as HistoryTransactionTypeFilter })}>
          <TabsList aria-label="Kind of entry">
            {TYPES.map(([type, label]) => (
              <TabsTrigger key={type} value={type}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Pick label="Department" all="All departments" value={filter.departmentId} options={data?.departments ?? []} onChange={(departmentId) => change({ departmentId, categoryId: "all" })} />
          <Pick label="Category" all="All categories" value={filter.categoryId} options={(data?.categories ?? []).filter((item) => filter.departmentId === "all" || item.departmentId === filter.departmentId)} onChange={(categoryId) => change({ categoryId })} />
          <Pick label="Person" all="Everyone" value={filter.actorUserId} options={data?.staffMembers ?? []} onChange={(actorUserId) => change({ actorUserId })} />
          <Pick label="Fixes" all="Fixed or not" value={filter.correctionStatus} options={FIXES} onChange={(status) => change({ correctionStatus: status as HistoryCorrectionStatusFilter })} />
        </div>
      </FilterPanel>

      {!isRangeReady(filter) ? (
        <EmptyState title="Choose both dates" description="Pick the first and the last day to see." />
      ) : error && !isStale ? (
        <ErrorState title="Unable to show these entries" description={error} onRetry={() => void reload()} />
      ) : !data || !totals ? (
        <Card role="status" aria-label="Loading entries">
          <CardContent className="p-2 sm:p-3">
            <SkeletonRows rows={6} />
          </CardContent>
        </Card>
      ) : (
        <div className={cn("space-y-5 transition-opacity duration-150", isStale && "opacity-60")}>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            {(
              [
                ["Cash in", totals.effectiveCashInPaise],
                ["Expenses", totals.effectiveExpensePaise],
                ["Handovers", totals.effectiveHandoverPaise],
                ["Count differences", totals.effectiveAdjustmentPaise],
              ] as const
            ).map(([label, paise]) => (
              <div key={label}>
                <dt className="text-xs text-[var(--foreground-secondary)]">{label}</dt>
                <dd>
                  <AmountDisplay paise={paise} size="md" />
                </dd>
              </div>
            ))}
          </dl>
          {data.transactions.length === 0 ? (
            <EmptyState
              title="Nothing matches"
              description="Try other dates or fewer filters."
              action={
                <Button variant="secondary" onClick={clear}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              <Card className="max-md:hidden">
                <CardContent className="p-3 sm:p-5">
                  <EntryTable entries={data.transactions} onSelect={setOpenEntry} />
                </CardContent>
              </Card>
              <div className="space-y-5 md:hidden">
                {groupByDay(data.transactions, (entry) => entry.businessDate).map((group) => (
                  <section key={group.day} aria-label={formatBusinessDate(group.day)} className="space-y-2">
                    <h3 className="px-1 text-sm font-semibold text-[var(--foreground)]">{formatBusinessDate(group.day)}</h3>
                    <Card>
                      <CardContent className="divide-y divide-[var(--hairline)] p-2">
                        {group.items.map((entry) => (
                          <EntryRow key={entry.id} entry={entry} onSelect={setOpenEntry} />
                        ))}
                      </CardContent>
                    </Card>
                  </section>
                ))}
              </div>
            </>
          )}
          {data.totalPages > 1 ? (
            <Pager page={data.page} totalPages={data.totalPages} totalCount={data.totalMatchedCount} noun="entries" onPageChange={(page) => change({ page })} />
          ) : null}
        </div>
      )}
      <EntryDialog id={openEntry} onClose={() => setOpenEntry(null)} />
    </div>
  );
}
