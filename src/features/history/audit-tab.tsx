"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { Details, EmptyState, ErrorState, FilterPanel, Pager, SkeletonRows } from "@/components/shared";
import { Button, Card, CardContent, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui";
import { useDebounced } from "@/hooks/use-debounced";
import { useLiveData } from "@/hooks/use-live-data";
import { cn } from "@/lib/utils";
import { historyService } from "@/services";
import type { AuditEvent, AuditEventType } from "@shared/types/audit";
import { AUDIT_LABELS } from "@shared/utils/audit-labels";
import { formatBusinessDate, formatDateTimeIST, formatTimeIST, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { auditFacts, auditSubject } from "./audit-text";
import { DateFilter, LAST_WEEK, isRangeReady } from "./date-filter";
import { groupByDay } from "./group-by-day";
import { Pick } from "./pick";

const START = { ...LAST_WEEK, actorUserId: "all", eventType: "all" as "all" | AuditEventType, searchQuery: "", page: 1 };
const ACTIONS = Object.entries(AUDIT_LABELS).map(([id, name]) => ({ id, name }));

function EventDetails({ event, onClose }: { event: AuditEvent; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{event.action}</DialogTitle>
          <DialogDescription>
            {event.actorName} · {formatDateTimeIST(event.occurredAt)}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4">
          <Details
            rows={[
              ["About", auditSubject(event.entityReferenceCode)],
              ...auditFacts(event).map(
                ({ label, from, to }) =>
                  [
                    label,
                    from ? (
                      <span key={label}>
                        <span className="text-[var(--foreground-secondary)] line-through">{from}</span> {to}
                      </span>
                    ) : (
                      to
                    ),
                  ] as const
              ),
              ["Reason", event.reason],
            ]}
          />
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AuditTab() {
  const [filter, setFilter] = React.useState(START);
  const asked = useDebounced(filter);
  const ready = isRangeReady(asked);
  const [opened, setOpened] = React.useState<AuditEvent | null>(null);
  const { data, error, isStale, reload } = useLiveData(
    `history:audit:${JSON.stringify(ready ? asked : LAST_WEEK)}`,
    () => historyService.getAdminAuditTrail({ ...(ready ? asked : START), pageSize: 20 }),
    { keepPrevious: true }
  );
  const change = (next: Partial<typeof START>) => setFilter((current) => ({ ...current, page: 1, ...next }));
  const clear = () => setFilter(START);

  return (
    <div className="space-y-5">
      <FilterPanel
        searchId="audit-search"
        searchLabel="Search activity"
        searchPlaceholder="Search"
        searchValue={filter.searchQuery}
        onSearchChange={(searchQuery) => change({ searchQuery })}
        activeCount={[filter.actorUserId, filter.eventType].filter((value) => value !== "all").length + (filter.datePreset === "last_7_days" ? 0 : 1)}
        summary={data ? `${data.totalMatchedCount} actions. Nobody can edit or delete this list.` : "Loading"}
        onClear={clear}
      >
        <DateFilter id="audit" value={filter} onChange={change} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Pick label="Person" all="Everyone" value={filter.actorUserId} options={data?.actors ?? []} onChange={(actorUserId) => change({ actorUserId })} />
          <Pick label="Action" all="All actions" value={filter.eventType} options={ACTIONS} onChange={(eventType) => change({ eventType: eventType as "all" | AuditEventType })} />
        </div>
      </FilterPanel>

      {!isRangeReady(filter) ? (
        <EmptyState title="Choose both dates" description="Pick the first and the last day to see." />
      ) : error && !isStale ? (
        <ErrorState title="Unable to show activity" description={error} onRetry={() => void reload()} />
      ) : !data ? (
        <Card role="status" aria-label="Loading activity">
          <CardContent className="p-2 sm:p-3">
            <SkeletonRows rows={6} />
          </CardContent>
        </Card>
      ) : data.events.length === 0 ? (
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
        <div className={cn("space-y-5 transition-opacity duration-150", isStale && "opacity-60")}>
          {groupByDay(data.events, (event) => getCurrentBusinessDateIST(new Date(event.occurredAt))).map((group) => (
            <section key={group.day} aria-label={formatBusinessDate(group.day)} className="space-y-2">
              <h3 className="px-1 text-sm font-semibold text-[var(--foreground)]">{formatBusinessDate(group.day)}</h3>
              <Card>
                <CardContent className="divide-y divide-[var(--hairline)] p-2 sm:p-3">
                  {group.items.map((event) => {
                    const [main] = auditFacts(event);
                    return (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => setOpened(event)}
                        className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors duration-150 hover:bg-[var(--surface-subtle)] active:bg-[var(--surface-recessed)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
                      >
                        <span className="min-w-0 flex-1 space-y-0.5">
                          <span className="block text-sm font-semibold break-words text-[var(--foreground)]">{event.action}</span>
                          <span className="block text-sm break-words text-[var(--foreground-secondary)]">{[auditSubject(event.entityReferenceCode), main?.to].filter(Boolean).join(" · ")}</span>
                          <span className="block text-xs text-[var(--muted-foreground)]">
                            {formatTimeIST(event.occurredAt)} · {event.actorName}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
                      </button>
                    );
                  })}
                </CardContent>
              </Card>
            </section>
          ))}
          {data.totalPages > 1 ? <Pager page={data.page} totalPages={data.totalPages} totalCount={data.totalMatchedCount} noun="actions" onPageChange={(page) => change({ page })} /> : null}
        </div>
      )}
      {opened ? <EventDetails event={opened} onClose={() => setOpened(null)} /> : null}
    </div>
  );
}
