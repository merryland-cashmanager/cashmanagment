"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import {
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
import { useStaffToday } from "@/features/staff-dashboard/hooks/use-staff-today";
import type { StaffTransactionTypeFilter } from "@/features/staff-dashboard/selectors/staff-selectors";
import { formatBusinessDate } from "@/lib/dates";
import { PersonalSummaryCards } from "./personal-summary-cards";
import { TransactionDetailDialog } from "./transaction-detail-dialog";
import { TransactionListItem } from "./transaction-list-item";

export function StaffTodayView() {
  const {
    data,
    isLoading,
    error,
    typeFilter,
    setTypeFilter,
    categoryId,
    setCategoryId,
    searchQuery,
    setSearchQuery,
    resetFilters,
    filteredTransactions,
    selectedTransactionId,
    detailState,
    openTransactionDetail,
    closeTransactionDetail,
    reload,
  } = useStaffToday();

  if (isLoading) {
    return (
      <div className="space-y-5" aria-label="Loading today's transactions">
        <LoadingState label="Loading today's personal transactions..." rows={4} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load today's entries"
        description={error ?? "Could not load your current-day transactions."}
        onRetry={() => void reload()}
      />
    );
  }

  const hasActiveFilters =
    typeFilter !== "all" ||
    categoryId !== "all" ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Today's Transactions"
        description={`Own current-day records for ${formatBusinessDate(
          data.businessDate
        )} (IST) · ${data.department?.name ?? "Counter"}`}
        badge={
          <StatusBadge
            status="open"
            label={`${data.personalSummary.transactionCount} Today`}
          />
        }
      />

      {/* Personal Current-Day Totals */}
      <PersonalSummaryCards summary={data.personalSummary} />

      {/* Filters & Search (Current Day Only) */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-1.5">
              <Label>Transaction Type</Label>
              <Tabs filter
                value={typeFilter}
                onValueChange={(value) =>
                  setTypeFilter(value as StaffTransactionTypeFilter)
                }
              >
                <TabsList>
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="cash_in">Cash In</TabsTrigger>
                  <TabsTrigger value="expense">Expense</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="grid flex-1 gap-3 sm:grid-cols-2 md:max-w-lg">
              <div className="space-y-1.5">
                <Label htmlFor="staff-today-category">Category</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger id="staff-today-category">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {data.assignedCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                        {cat.isProvisional ? " (Provisional)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="staff-today-search">Search Today</Label>
                <SearchInput
                  id="staff-today-search"
                  elevation="recessed"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onClear={() => setSearchQuery("")}
                  placeholder="Name, ref, purpose..."
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--foreground-secondary)]">
            <span>
              Showing {filteredTransactions.length} of{" "}
              {data.transactions.length} personal current-day entries
            </span>
            {hasActiveFilters ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-8 px-2.5 text-xs"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Transaction List */}
      {data.transactions.length === 0 ? (
        <EmptyState
          title="No entries recorded today"
          description="You have not recorded any Cash In or Expense transactions for the current IST business day."
        />
      ) : filteredTransactions.length === 0 ? (
        <EmptyState
          title="No matching current-day entries"
          description="No authorized transactions for today matched your selected filters or search query."
          action={
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>Clear Filters</span>
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-2.5 sm:p-3">
            <div className="rounded-[14px] bg-[var(--surface)] p-1 shadow-[var(--shadow-recessed-sm)]">
              {filteredTransactions.map((tx, index) => (
                <React.Fragment key={tx.id}>
                  {index > 0 ? <Separator className="my-1" /> : null}
                  <TransactionListItem
                    transaction={tx}
                    onSelect={(txId) => void openTransactionDetail(txId)}
                  />
                </React.Fragment>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <TransactionDetailDialog
        open={selectedTransactionId !== null}
        onOpenChange={(open) => {
          if (!open) closeTransactionDetail();
        }}
        isLoading={detailState.isLoading}
        transaction={detailState.transaction}
        error={detailState.error}
        assignedCategories={data.assignedCategories}
        onCorrectionSubmitted={() => void reload()}
      />
    </div>
  );
}
