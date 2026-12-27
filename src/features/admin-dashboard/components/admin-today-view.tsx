"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import {
  AmountDisplay,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { SearchInput } from "@/components/ui/search-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminToday } from "@/features/admin-dashboard/hooks/use-admin-today";
import type { AdminTransactionTypeFilter } from "@/features/admin-dashboard/selectors/admin-selectors";
import { formatBusinessDate } from "@/lib/dates";
import { AdminTransactionDetailDialog } from "./admin-transaction-detail-dialog";
import { AdminTransactionListItem } from "./admin-transaction-list-item";

export function AdminTodayView() {
  const {
    data,
    isLoading,
    error,
    typeFilter,
    departmentId,
    actorUserId,
    categoryId,
    searchQuery,
    setTypeFilter,
    setDepartmentId,
    setActorUserId,
    setCategoryId,
    setSearchQuery,
    resetFilters,
    filteredTransactions,
    filteredSummary,
    selectedTransactionId,
    detailState,
    openTransactionDetail,
    closeTransactionDetail,
    reload,
  } = useAdminToday();

  if (isLoading) {
    return (
      <div className="space-y-5" aria-label="Loading current-day activity">
        <LoadingState label="Loading today's Admin counter activity..." rows={4} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load today's activity"
        description={
          error ?? "Could not load current-day counter activity right now."
        }
        onRetry={() => void reload()}
      />
    );
  }

  const hasActiveFilters =
    typeFilter !== "all" ||
    departmentId !== "all" ||
    actorUserId !== "all" ||
    categoryId !== "all" ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 gap-2 text-[var(--foreground-secondary)]"
        >
          <Link href="/admin">
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        </Button>

        <div className="flex items-center gap-2 rounded-full border border-white/60 bg-[var(--surface)] px-3.5 py-1.5 shadow-[var(--shadow-raised-sm)]">
          <span className="text-xs font-medium text-[var(--foreground-secondary)]">
            Global Shared Balance (Unaffected by Filters)
          </span>
          <AmountDisplay
            paise={data.sharedCounter.sharedCashBalancePaise}
            size="sm"
            className="font-semibold text-[var(--primary)]"
          />
        </div>
      </div>

      <PageHeader
        title="Today's Counter Activity"
        description={`Current-day ledger entries across all staff for ${formatBusinessDate(
          data.businessDate
        )} (IST).`}
        badge={
          <StatusBadge
            status="open"
            label={`${data.transactions.length} Today`}
          />
        }
      />

      {/* Current-Day Filters */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="space-y-1.5">
            <Label>Transaction Type</Label>
            <Tabs filter
              value={typeFilter}
              onValueChange={(value) =>
                setTypeFilter(value as AdminTransactionTypeFilter)
              }
            >
              <TabsList className="flex-wrap">
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="cash_in">Cash In</TabsTrigger>
                <TabsTrigger value="expense">Expenses</TabsTrigger>
                <TabsTrigger value="handover">Handover</TabsTrigger>
                <TabsTrigger value="adjustment">Adjustments</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-today-department">Department</Label>
              <Select value={departmentId} onValueChange={setDepartmentId}>
                <SelectTrigger id="admin-today-department">
                  <SelectValue placeholder="All Departments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Departments</SelectItem>
                  {data.departments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.id}>
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-today-staff">Staff Member</Label>
              <Select value={actorUserId} onValueChange={setActorUserId}>
                <SelectTrigger id="admin-today-staff">
                  <SelectValue placeholder="All Staff" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Staff</SelectItem>
                  {data.staffMembers.map((staff) => (
                    <SelectItem key={staff.id} value={staff.id}>
                      {staff.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-today-category">Category</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger id="admin-today-category">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {data.categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name}
                      {cat.isProvisional ? " (Provisional)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-today-search">Search Today</Label>
              <SearchInput
                id="admin-today-search"
                elevation="recessed"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClear={() => setSearchQuery("")}
                placeholder="Ref, name, purpose..."
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--foreground-secondary)]">
            <span>
              Showing {filteredTransactions.length} of{" "}
              {data.transactions.length} current-day records
            </span>
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-9 gap-1.5 px-2.5 text-xs"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </Button>
            ) : null}
          </div>

          {/* Filtered Activity Totals (explicitly separated from Shared Balance) */}
          <Separator />
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-[12px] bg-[var(--surface-subtle)] p-2.5 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[11px] text-[var(--muted-foreground)]">
                Filtered Cash In
              </span>
              <AmountDisplay
                paise={filteredSummary.cashInPaise}
                tone="positive"
                size="sm"
                className="mt-0.5"
              />
            </div>
            <div className="rounded-[12px] bg-[var(--surface-subtle)] p-2.5 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[11px] text-[var(--muted-foreground)]">
                Filtered Expenses
              </span>
              <AmountDisplay
                paise={filteredSummary.expensePaise}
                tone="negative"
                size="sm"
                className="mt-0.5"
              />
            </div>
            <div className="rounded-[12px] bg-[var(--surface-subtle)] p-2.5 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[11px] text-[var(--muted-foreground)]">
                Filtered Handover
              </span>
              <AmountDisplay
                paise={filteredSummary.handoverPaise}
                tone={
                  filteredSummary.handoverPaise > 0 ? "negative" : "muted"
                }
                size="sm"
                className="mt-0.5"
              />
            </div>
            <div className="rounded-[12px] bg-[var(--surface-subtle)] p-2.5 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[11px] text-[var(--muted-foreground)]">
                Filtered Adjustments
              </span>
              <AmountDisplay
                paise={filteredSummary.adjustmentPaise}
                tone={
                  filteredSummary.adjustmentPaise > 0
                    ? "positive"
                    : filteredSummary.adjustmentPaise < 0
                      ? "negative"
                      : "muted"
                }
                size="sm"
                className="mt-0.5"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {filteredTransactions.length === 0 ? (
        <EmptyState
          title={
            hasActiveFilters
              ? "No matching records today"
              : "No counter transactions today"
          }
          description={
            hasActiveFilters
              ? "Try resetting your current-day filters or search query."
              : "Cash In, Expense, and Handover records created today will appear here."
          }
          action={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Clear Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="p-2 sm:p-3">
            <div className="divide-y divide-[var(--border)]/50">
              {filteredTransactions.map((tx) => (
                <AdminTransactionListItem
                  key={tx.id}
                  transaction={tx}
                  onSelect={(txId) => void openTransactionDetail(txId)}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <AdminTransactionDetailDialog
        open={Boolean(selectedTransactionId)}
        onOpenChange={(open) => {
          if (!open) closeTransactionDetail();
        }}
        isLoading={detailState?.isLoading ?? false}
        transaction={detailState?.transaction ?? null}
        error={detailState?.error ?? null}
        onSelectRelatedTransaction={(id) => void openTransactionDetail(id)}
        onCorrectionCommitted={() => void reload()}
      />
    </div>
  );
}

