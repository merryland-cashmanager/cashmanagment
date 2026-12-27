"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Info,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { SearchInput } from "@/components/ui/search-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { historyService } from "@/services";
import { DEMO_LEDGER_EVENT, DEMO_LEDGER_STORAGE_KEY } from "@/stores";
import type {
  AdminAuditTrailResult,
  AuditEvent,
  AuditEventType,
  HistoryDatePreset,
} from "@/types";

const AUDIT_EVENT_OPTIONS: { value: "all" | AuditEventType; label: string }[] = [
  { value: "all", label: "All Audit Events" },
  { value: "login", label: "Login" },
  { value: "logout", label: "Logout" },
  { value: "session_revoked", label: "Session revoked" },
  { value: "access_denied", label: "Access denied" },
  { value: "cash_in_created", label: "Cash In Created" },
  { value: "expense_created", label: "Expense Created" },
  { value: "handover_created", label: "Handover Created" },
  { value: "closing_submitted", label: "Closing Submitted" },
  { value: "closing_recount_requested", label: "Recount Requested" },
  { value: "closing_resubmitted", label: "Closing Resubmitted" },
  { value: "closing_verified_locked", label: "Closing Verified & Locked" },
  { value: "closing_adjustment_created", label: "Closing Adjustment Created" },
  { value: "opening_balance_reconciled", label: "Opening Reconciled" },
  { value: "correction_requested", label: "Correction Requested" },
  { value: "correction_request_rejected", label: "Correction Rejected" },
  { value: "correction_committed", label: "Correction Committed" },
  { value: "reversal_created", label: "Reversal Created" },
  { value: "replacement_created", label: "Replacement Created" },
  { value: "staff_account_created", label: "Staff Created" },
  { value: "staff_details_updated", label: "Staff Details Updated" },
  { value: "staff_password_reset", label: "Staff Password Reset" },
  { value: "staff_activated", label: "Staff Activated" },
  { value: "staff_deactivated", label: "Staff Deactivated" },
  { value: "staff_department_changed", label: "Staff Department Changed" },
  { value: "staff_categories_updated", label: "Staff Categories Updated" },
  { value: "category_created", label: "Category Created" },
  { value: "category_updated", label: "Category Updated" },
  { value: "category_activated", label: "Category Activated" },
  { value: "category_deactivated", label: "Category Deactivated" },
];

export function HistoryAuditTab() {
  const [datePreset, setDatePreset] =
    React.useState<HistoryDatePreset>("last_7_days");
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");
  const [actorUserId, setActorUserId] = React.useState("all");
  const [eventType, setEventType] = React.useState<"all" | AuditEventType>(
    "all"
  );
  const [searchQuery, setSearchQuery] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [reloadTick, setReloadTick] = React.useState(0);
  const [settled, setSettled] = React.useState<{
    queryKey: string;
    data: AdminAuditTrailResult | null;
    error: string | null;
  } | null>(null);
  const [selectedEvent, setSelectedEvent] = React.useState<AuditEvent | null>(
    null
  );

  const currentQueryKey = `${datePreset}|${fromDate}|${toDate}|${actorUserId}|${eventType}|${searchQuery}|${page}|${reloadTick}`;

  const triggerReload = React.useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void historyService
      .getAdminAuditTrail({
        datePreset,
        fromDate,
        toDate,
        actorUserId,
        eventType,
        searchQuery,
        page,
        pageSize: 15,
      })
      .then((res) => {
        if (cancelled) return;
        if (!res.ok) {
          setSettled({
            queryKey: currentQueryKey,
            data: null,
            error: res.error.message,
          });
          return;
        }
        setSettled({ queryKey: currentQueryKey, data: res.data, error: null });
      });
    return () => {
      cancelled = true;
    };
  }, [
    currentQueryKey,
    datePreset,
    fromDate,
    toDate,
    actorUserId,
    eventType,
    searchQuery,
    page,
  ]);

  const isLoading = !settled;
  const isRefreshing = Boolean(settled && settled.queryKey !== currentQueryKey);
  const data = settled?.data ?? null;
  const error = settled?.queryKey === currentQueryKey ? settled.error : null;

  React.useEffect(() => {
    function handleUpdate() {
      triggerReload();
    }
    function handleStorage(e: StorageEvent) {
      if (e.key === DEMO_LEDGER_STORAGE_KEY || e.key === null) {
        triggerReload();
      }
    }
    window.addEventListener(DEMO_LEDGER_EVENT, handleUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(DEMO_LEDGER_EVENT, handleUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, [triggerReload]);

  function clearFilters() {
    setDatePreset("last_7_days");
    setFromDate("");
    setToDate("");
    setActorUserId("all");
    setEventType("all");
    setSearchQuery("");
    setPage(1);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--primary)]/25 bg-[#287653]/8 p-3.5 text-xs text-[var(--foreground)]">
        <Info
          className="mt-0.5 size-4 shrink-0 text-[var(--primary)]"
          aria-hidden="true"
        />
        <span>
          Read-only operational audit stream. Records created prior to Phase 09
          do not have fabricated audit entries; production append-only audit
          immutability requires server-side PostgreSQL triggers.
        </span>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="space-y-1.5">
            <Label>Date Range (IST Business Date)</Label>
            <Tabs filter
              value={datePreset}
              onValueChange={(v) => {
                setDatePreset(v as HistoryDatePreset);
                setPage(1);
              }}
            >
              <TabsList className="flex-wrap">
                <TabsTrigger value="today">Today</TabsTrigger>
                <TabsTrigger value="yesterday">Yesterday</TabsTrigger>
                <TabsTrigger value="last_7_days">Last 7 Days</TabsTrigger>
                <TabsTrigger value="this_month">This Month</TabsTrigger>
                <TabsTrigger value="custom">Custom Range</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {datePreset === "custom" ? (
            <div className="grid gap-3 rounded-[14px] bg-[var(--surface-subtle)]/60 p-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="audit-from-date">From Date (IST)</Label>
                <Input
                  id="audit-from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="audit-to-date">To Date (IST)</Label>
                <Input
                  id="audit-to-date"
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="audit-actor-filter">Actor</Label>
              <Select
                value={actorUserId}
                onValueChange={(v) => {
                  setActorUserId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger id="audit-actor-filter">
                  <SelectValue placeholder="All Actors" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Actors</SelectItem>
                  {(data?.actors ?? []).map((actor) => (
                    <SelectItem key={actor.id} value={actor.id}>
                      {actor.name} ({actor.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-event-filter">Event Type</Label>
              <Select
                value={eventType}
                onValueChange={(v) => {
                  setEventType(v as "all" | AuditEventType);
                  setPage(1);
                }}
              >
                <SelectTrigger id="audit-event-filter">
                  <SelectValue placeholder="All Audit Events" />
                </SelectTrigger>
                <SelectContent>
                  {AUDIT_EVENT_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="history-audit-search">
                Search Entity Ref / Summary
              </Label>
              <SearchInput
                id="history-audit-search"
                elevation="recessed"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                onClear={() => {
                  setSearchQuery("");
                  setPage(1);
                }}
                placeholder="Ref, action, actor..."
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--foreground-secondary)]">
              {data ? `${data.totalMatchedCount} audit events matched` : ""}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={clearFilters}
              className="min-h-11 gap-1.5"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>Clear Filters</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading audit events..." rows={4} />
      ) : error ? (
        <ErrorState
          title="Unable to load audit trail"
          description={error}
          onRetry={triggerReload}
        />
      ) : !data || data.events.length === 0 ? (
        <EmptyState
          title="No audit events found"
          description="New financial actions, closing steps, correction requests, and Admin corrections generate audit events automatically."
        />
      ) : (
        <Card className={isRefreshing ? "opacity-75 transition-opacity" : undefined}>
          <CardContent className="space-y-3 p-3 sm:p-5">
            <div className="divide-y divide-[var(--border)]/50 rounded-[14px] bg-[var(--surface)] px-3 py-1 shadow-[var(--shadow-recessed-sm)]">
              {data.events.map((evt) => (
                <div
                  key={evt.id}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {evt.eventType}
                      </Badge>
                      {evt.entityReferenceCode ? (
                        <Badge variant="neutral" className="font-mono text-[10px]">
                          {evt.entityReferenceCode}
                        </Badge>
                      ) : null}
                      <span className="text-xs font-semibold text-[var(--foreground)]">
                        {evt.action}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--foreground-secondary)]">
                      {evt.summary}
                    </p>
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      {evt.actorName} ({evt.actorRole}) · IST Day{" "}
                      {formatBusinessDate(evt.businessDate)} ·{" "}
                      {formatDateTimeIST(evt.occurredAt)}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedEvent(evt)}
                    className="min-h-11 shrink-0 gap-1.5 text-xs"
                  >
                    <Eye className="size-3.5" aria-hidden="true" />
                    <span>Inspect</span>
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
              <span className="text-[var(--foreground-secondary)]">
                Page {data.page} of {data.totalPages} ({data.totalMatchedCount}{" "}
                events)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-11 gap-1"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  <span>Previous</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={data.page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-11 gap-1"
                >
                  <span>Next</span>
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Read-Only Audit Event Detail Dialog */}
      <Dialog
        open={Boolean(selectedEvent)}
        onOpenChange={(open) => {
          if (!open) setSelectedEvent(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck
                className="size-4.5 text-[var(--primary)]"
                aria-hidden="true"
              />
              <span>Audit Event Details</span>
            </DialogTitle>
            <DialogDescription>
              Read-only operational audit record. Edit and deletion controls are
              disabled.
            </DialogDescription>
          </DialogHeader>

          {selectedEvent ? (
            <div className="mt-2 space-y-3 text-xs">
              <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface)] px-4 py-1 shadow-[var(--shadow-recessed-sm)]">
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-[var(--muted-foreground)]">Event ID</dt>
                  <dd className="font-mono">{selectedEvent.id}</dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-[var(--muted-foreground)]">Event Type</dt>
                  <dd className="font-mono font-semibold">
                    {selectedEvent.eventType}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-[var(--muted-foreground)]">Actor</dt>
                  <dd className="font-medium">
                    {selectedEvent.actorName} ({selectedEvent.actorRole})
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-[var(--muted-foreground)]">
                    Business Date (IST)
                  </dt>
                  <dd>{formatBusinessDate(selectedEvent.businessDate)}</dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-[var(--muted-foreground)]">Timestamp</dt>
                  <dd>{formatDateTimeIST(selectedEvent.occurredAt)}</dd>
                </div>
                {selectedEvent.relatedTransactionRefs?.length ? (
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[var(--muted-foreground)]">
                      Linked References
                    </dt>
                    <dd className="text-right font-mono font-semibold">
                      {selectedEvent.relatedTransactionRefs.join(", ")}
                    </dd>
                  </div>
                ) : null}
                {selectedEvent.reason ? (
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[var(--muted-foreground)]">Reason</dt>
                    <dd className="text-right font-medium">
                      {selectedEvent.reason}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <p className="rounded-[12px] bg-[var(--surface-subtle)]/70 p-3 text-[var(--foreground)]">
                {selectedEvent.summary}
              </p>

              {selectedEvent.beforeValues || selectedEvent.afterValues ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {selectedEvent.beforeValues ? (
                    <div className="rounded-[12px] bg-[var(--surface)] p-3 shadow-[var(--shadow-recessed-sm)]">
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                        Before Values
                      </p>
                      <pre className="overflow-x-auto font-mono text-[11px] text-[var(--foreground)]">
                        {JSON.stringify(selectedEvent.beforeValues, null, 2)}
                      </pre>
                    </div>
                  ) : null}
                  {selectedEvent.afterValues ? (
                    <div className="rounded-[12px] bg-[var(--surface)] p-3 shadow-[var(--shadow-recessed-sm)]">
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--primary)]">
                        After Values
                      </p>
                      <pre className="overflow-x-auto font-mono text-[11px] text-[var(--foreground)]">
                        {JSON.stringify(selectedEvent.afterValues, null, 2)}
                      </pre>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSelectedEvent(null)}
              className="min-h-11"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
