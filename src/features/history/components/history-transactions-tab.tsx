"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Eye, RotateCcw } from "lucide-react";
import {
  AmountDisplay,
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { AdminTransactionDetailDialog } from "@/features/admin-dashboard/components/admin-transaction-detail-dialog";
import { AdminTransactionListItem } from "@/features/admin-dashboard/components/admin-transaction-list-item";
import { getAdminTransactionPrimaryLabel } from "@/features/admin-dashboard/selectors/admin-selectors";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { adminDashboardService, historyService } from "@/services";
import { DEMO_LEDGER_EVENT, DEMO_LEDGER_STORAGE_KEY } from "@/stores";
import type {
  AdminHistoryTransactionsResult,
  AdminSafeTransaction,
  HistoryCorrectionStatusFilter,
  HistoryDatePreset,
  HistoryTransactionTypeFilter,
} from "@/types";

export interface HistoryTransactionsTabProps {
  onSharedBalanceRefresh?: (balancePaise: number) => void;
}

export function HistoryTransactionsTab({
  onSharedBalanceRefresh,
}: HistoryTransactionsTabProps) {
  const [datePreset, setDatePreset] =
    React.useState<HistoryDatePreset>("last_7_days");
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");
  const [typeFilter, setTypeFilter] =
    React.useState<HistoryTransactionTypeFilter>("all");
  const [departmentId, setDepartmentId] = React.useState("all");
  const [categoryId, setCategoryId] = React.useState("all");
  const [actorUserId, setActorUserId] = React.useState("all");
  const [correctionStatus, setCorrectionStatus] =
    React.useState<HistoryCorrectionStatusFilter>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [reloadTick, setReloadTick] = React.useState(0);
  const [settled, setSettled] = React.useState<{
    queryKey: string;
    data: AdminHistoryTransactionsResult | null;
    error: string | null;
  } | null>(null);

  const [selectedTxId, setSelectedTxId] = React.useState<string | null>(null);
  const [detailState, setDetailState] = React.useState<{
    isLoading: boolean;
    transaction: AdminSafeTransaction | null;
    error: string | null;
  }>({ isLoading: false, transaction: null, error: null });

  const detailSeqRef = React.useRef(0);
  const currentQueryKey = `${datePreset}|${fromDate}|${toDate}|${typeFilter}|${departmentId}|${categoryId}|${actorUserId}|${correctionStatus}|${searchQuery}|${page}|${reloadTick}`;

  const triggerReload = React.useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void historyService
      .getAdminHistoryTransactions({
        datePreset,
        fromDate,
        toDate,
        typeFilter,
        departmentId,
        categoryId,
        actorUserId,
        correctionStatus,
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
        setSettled({
          queryKey: currentQueryKey,
          data: res.data,
          error: null,
        });
        onSharedBalanceRefresh?.(
          res.data.liveSharedCounter.sharedCashBalancePaise
        );
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentQueryKey,
    datePreset,
    fromDate,
    toDate,
    typeFilter,
    departmentId,
    categoryId,
    actorUserId,
    correctionStatus,
    searchQuery,
    page,
    onSharedBalanceRefresh,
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

  async function openTransactionDetail(txId: string) {
    const seq = ++detailSeqRef.current;
    setSelectedTxId(txId);
    setDetailState({ isLoading: true, transaction: null, error: null });
    const res = await adminDashboardService.getAuthorizedAdminTransactionDetail(
      txId
    );
    if (seq !== detailSeqRef.current) return;
    if (!res.ok) {
      setDetailState({
        isLoading: false,
        transaction: null,
        error: res.error.message,
      });
      return;
    }
    setDetailState({
      isLoading: false,
      transaction: res.data,
      error: null,
    });
  }

  function clearFilters() {
    setDatePreset("last_7_days");
    setFromDate("");
    setToDate("");
    setTypeFilter("all");
    setDepartmentId("all");
    setCategoryId("all");
    setActorUserId("all");
    setCorrectionStatus("all");
    setSearchQuery("");
    setPage(1);
  }

  const hasCustomDatesReady =
    datePreset !== "custom" || (fromDate.trim().length > 0 && toDate.trim().length > 0);

  return (
    <div className="space-y-5">
      {/* Filter Card */}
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
                <Label htmlFor="history-from-date">From Date (IST)</Label>
                <Input
                  id="history-from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="history-to-date">To Date (IST)</Label>
                <Input
                  id="history-to-date"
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

          <div className="space-y-1.5">
            <Label>Transaction Type</Label>
            <Tabs filter
              value={typeFilter}
              onValueChange={(v) => {
                setTypeFilter(v as HistoryTransactionTypeFilter);
                setPage(1);
              }}
            >
              <TabsList className="flex-wrap">
                <TabsTrigger value="all">All Types</TabsTrigger>
                <TabsTrigger value="cash_in">Cash In</TabsTrigger>
                <TabsTrigger value="expense">Expense</TabsTrigger>
                <TabsTrigger value="handover">Handover</TabsTrigger>
                <TabsTrigger value="adjustment">Adjustments</TabsTrigger>
                <TabsTrigger value="correction_related">
                  Corrections
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="history-department">Department</Label>
              <Select
                value={departmentId}
                onValueChange={(v) => {
                  setDepartmentId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger id="history-department">
                  <SelectValue placeholder="All Departments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Departments</SelectItem>
                  {(data?.departments ?? []).map((dept) => (
                    <SelectItem key={dept.id} value={dept.id}>
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="history-category">Category</Label>
              <Select
                value={categoryId}
                onValueChange={(v) => {
                  setCategoryId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger id="history-category">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {(data?.categories ?? []).map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name}
                      {cat.isProvisional ? " (Provisional)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="history-staff">Staff Member</Label>
              <Select
                value={actorUserId}
                onValueChange={(v) => {
                  setActorUserId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger id="history-staff">
                  <SelectValue placeholder="All Staff" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Staff</SelectItem>
                  {(data?.staffMembers ?? []).map((staff) => (
                    <SelectItem key={staff.id} value={staff.id}>
                      {staff.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="history-corr-status">Correction Status</Label>
              <Select
                value={correctionStatus}
                onValueChange={(v) => {
                  setCorrectionStatus(v as HistoryCorrectionStatusFilter);
                  setPage(1);
                }}
              >
                <SelectTrigger id="history-corr-status">
                  <SelectValue placeholder="All Records" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Records</SelectItem>
                  <SelectItem value="effective">Effective Only</SelectItem>
                  <SelectItem value="corrected">Corrected (Orig / Repl)</SelectItem>
                  <SelectItem value="reversed">Reversal Entries</SelectItem>
                  <SelectItem value="superseded">Superseded Originals</SelectItem>
                  <SelectItem value="pending_request">Pending Request</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="history-tx-search">Search Reference / Notes</Label>
              <SearchInput
                id="history-tx-search"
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
                placeholder="Ref, name, purpose..."
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--foreground-secondary)]">
            <span>
              {data
                ? `Showing ${formatBusinessDate(
                    data.resolvedFromDate
                  )} → ${formatBusinessDate(data.resolvedToDate)} · ${
                    data.effectiveSummary.effectiveCount
                  } effective (${data.effectiveSummary.rawAuditCount} raw audit rows)`
                : "Select filters to query historical ledger"}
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

      {/* Effective Filtered Activity Summary (strictly separated from Global Shared Balance) */}
      {data && !error ? (
        <Card variant="recessed">
          <CardContent className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Filtered Effective Activity (Excludes Superseded / Reversal Double-Counting)
              </p>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Does not represent physical cash on hand
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-[var(--muted-foreground)]">
                  Effective Cash In
                </p>
                <AmountDisplay
                  paise={data.effectiveSummary.effectiveCashInPaise}
                  tone="positive"
                  showPlus
                  size="sm"
                />
              </div>
              <div>
                <p className="text-[11px] text-[var(--muted-foreground)]">
                  Effective Expenses
                </p>
                <AmountDisplay
                  paise={data.effectiveSummary.effectiveExpensePaise}
                  tone="negative"
                  size="sm"
                />
              </div>
              <div>
                <p className="text-[11px] text-[var(--muted-foreground)]">
                  Effective Handover
                </p>
                <AmountDisplay
                  paise={data.effectiveSummary.effectiveHandoverPaise}
                  size="sm"
                />
              </div>
              <div>
                <p className="text-[11px] text-[var(--muted-foreground)]">
                  Closing Adjustments
                </p>
                <AmountDisplay
                  paise={data.effectiveSummary.effectiveAdjustmentPaise}
                  showPlus={
                    data.effectiveSummary.effectiveAdjustmentPaise > 0
                  }
                  size="sm"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Content */}
      {!hasCustomDatesReady ? (
        <EmptyState
          title="Select custom date bounds"
          description="Choose both From Date and To Date in IST to query the ledger."
        />
      ) : isLoading ? (
        <LoadingState label="Querying historical ledger..." rows={4} />
      ) : error ? (
        <ErrorState
          title="Invalid or unavailable history query"
          description={error}
          onRetry={triggerReload}
        />
      ) : !data || data.transactions.length === 0 ? (
        <EmptyState
          title="No matching historical records"
          description="No ledger entries matched your selected IST date range, filters, or search query."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={clearFilters}
              className="min-h-11"
            >
              Clear Filters
            </Button>
          }
        />
      ) : (
        <Card className={isRefreshing ? "opacity-75 transition-opacity" : undefined}>
          <CardContent className="space-y-4 p-3 sm:p-5">
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--muted-foreground)]">
                    <th className="py-2.5 pr-3 font-semibold">Ref &amp; Date</th>
                    <th className="px-3 py-2.5 font-semibold">Type &amp; Status</th>
                    <th className="px-3 py-2.5 font-semibold">Details</th>
                    <th className="px-3 py-2.5 font-semibold">Recorded By</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Amount
                    </th>
                    <th className="py-2.5 pl-3 text-right font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/50">
                  {data.transactions.map((tx) => {
                    const isPositive =
                      tx.entryRole === "reversal"
                        ? tx.amountPaise > 0
                        : tx.type === "cash_in" ||
                          (tx.type === "adjustment" && tx.amountPaise > 0);
                    return (
                      <tr
                        key={tx.id}
                        className={
                          tx.effectiveStatus === "superseded"
                            ? "opacity-70 transition-colors hover:bg-white/35"
                            : "transition-colors hover:bg-white/45"
                        }
                      >
                        <td className="py-3 pr-3 align-top">
                          <p className="font-mono font-semibold text-[var(--foreground)]">
                            {tx.referenceCode}
                          </p>
                          <p className="text-[11px] text-[var(--muted-foreground)]">
                            {formatBusinessDate(tx.businessDate)}
                          </p>
                          <p className="text-[10px] text-[var(--muted-foreground)]">
                            {formatDateTimeIST(tx.createdAt)}
                          </p>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="flex flex-wrap gap-1">
                            <Badge
                              variant={
                                tx.type === "cash_in"
                                  ? "success"
                                  : tx.type === "expense"
                                    ? "destructive"
                                    : tx.type === "handover"
                                      ? "warning"
                                      : "outline"
                              }
                              className="text-[10px]"
                            >
                              {tx.type === "cash_in"
                                ? "Cash In"
                                : tx.type === "expense"
                                  ? "Expense"
                                  : tx.type === "handover"
                                    ? "Handover"
                                    : "Adjustment"}
                            </Badge>
                            {tx.effectiveStatus === "superseded" ? (
                              <Badge variant="outline" className="text-[10px]">
                                Superseded
                              </Badge>
                            ) : tx.entryRole === "reversal" ? (
                              <Badge variant="warning" className="text-[10px]">
                                Reversal
                              </Badge>
                            ) : tx.entryRole === "replacement" ? (
                              <Badge variant="success" className="text-[10px]">
                                Corrected
                              </Badge>
                            ) : (
                              <Badge variant="neutral" className="text-[10px]">
                                Effective
                              </Badge>
                            )}
                            {tx.pendingCorrectionRequestId ? (
                              <Badge variant="warning" className="text-[10px]">
                                Pending Req
                              </Badge>
                            ) : null}
                          </div>
                        </td>
                        <td className="max-w-xs px-3 py-3 align-top">
                          <p className="font-semibold text-[var(--foreground)]">
                            {tx.categoryName} · {tx.departmentName}
                          </p>
                          <p className="truncate text-[var(--foreground-secondary)]">
                            {getAdminTransactionPrimaryLabel(tx)}
                          </p>
                        </td>
                        <td className="px-3 py-3 align-top text-[var(--foreground)]">
                          <p>{tx.actorName}</p>
                          {tx.correctedByAdminName ? (
                            <p className="text-[10px] text-[var(--muted-foreground)]">
                              Admin: {tx.correctedByAdminName}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 text-right align-top">
                          <span
                            className={`tabular-nums-inr font-semibold ${
                              tx.effectiveStatus === "superseded"
                                ? "line-through text-[var(--muted-foreground)]"
                                : isPositive
                                  ? "text-[var(--success)]"
                                  : tx.type === "expense" ||
                                      tx.amountPaise < 0
                                    ? "text-[var(--destructive)]"
                                    : "text-[var(--foreground)]"
                            }`}
                          >
                            {isPositive && tx.amountPaise > 0 ? "+" : ""}
                            {formatINR(tx.amountPaise)}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right align-top">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => void openTransactionDetail(tx.id)}
                            className="min-h-11 gap-1.5 text-xs"
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                            <span>Inspect</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-[var(--border)]/50 md:hidden">
              {data.transactions.map((tx) => (
                <div key={tx.id} className="space-y-1 py-1">
                  <p className="px-3 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    {formatBusinessDate(tx.businessDate)}
                  </p>
                  <AdminTransactionListItem
                    transaction={tx}
                    onSelect={(txId) => void openTransactionDetail(txId)}
                  />
                </div>
              ))}
            </div>

            {/* Bounded Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)]/60 pt-3 text-xs">
              <span className="text-[var(--foreground-secondary)]">
                Page {data.page} of {data.totalPages} ({data.totalMatchedCount}{" "}
                matched entries)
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

      <AdminTransactionDetailDialog
        open={Boolean(selectedTxId)}
        onOpenChange={(open) => {
          if (!open) setSelectedTxId(null);
        }}
        isLoading={detailState.isLoading}
        transaction={detailState.transaction}
        error={detailState.error}
        onSelectRelatedTransaction={(id) => void openTransactionDetail(id)}
        onCorrectionCommitted={triggerReload}
      />
    </div>
  );
}
