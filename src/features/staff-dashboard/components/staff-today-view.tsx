"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  FilterPanel,
  PageHeader,
  PageSkeleton,
  StatusBadge,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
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
import { formatBusinessDate } from "@shared/utils/dates";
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
      <PageSkeleton kind="list" label="Loading today's entries" />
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Today's Transactions"
        description={`Your entries for ${formatBusinessDate(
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

      <FilterPanel
        searchId="staff-today-search"
        searchLabel="Search today"
        searchPlaceholder="Name, ref, purpose"
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        activeCount={[typeFilter, categoryId].filter((value) => value !== "all").length}
        summary={`${filteredTransactions.length} of ${data.transactions.length} entries`}
        onClear={resetFilters}
      >
        <div className="grid gap-4 sm:grid-cols-2">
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
        </div>
      </FilterPanel>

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
            <div>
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
