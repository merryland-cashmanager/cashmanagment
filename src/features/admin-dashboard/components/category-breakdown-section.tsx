"use client";

import * as React from "react";
import {
  AmountDisplay,
  EmptyState,
  SectionHeader,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AdminCategorySummary } from "@/types";

export interface CategoryBreakdownSectionProps {
  categories: readonly AdminCategorySummary[];
}

export function CategoryBreakdownSection({
  categories,
}: CategoryBreakdownSectionProps) {
  const [mode, setMode] = React.useState<"cash_in" | "expense">("cash_in");

  const visibleCategories = React.useMemo(
    () =>
      categories.filter((cat) =>
        mode === "cash_in" ? cat.supportsCashIn : cat.supportsExpense
      ),
    [categories, mode]
  );

  const hasActivityInTab = visibleCategories.some((cat) =>
    mode === "cash_in" ? cat.cashInCount > 0 : cat.expenseCount > 0
  );

  return (
    <section
      aria-label="Category breakdown"
      data-testid="admin-category-breakdown"
      className="space-y-3"
    >
      <SectionHeader
        title="Category Breakdown"
        description="Current-day collections and expenses by category; consolidated sales counts stay distinct from ledger entry counts."
        actions={
          <Tabs filter
            value={mode}
            onValueChange={(v) => {
              if (v === "cash_in" || v === "expense") setMode(v);
            }}
          >
            <TabsList aria-label="Category summary mode">
              <TabsTrigger value="cash_in">Cash In</TabsTrigger>
              <TabsTrigger value="expense">Expenses</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      {visibleCategories.length === 0 || !hasActivityInTab ? (
        <EmptyState
          title={`No ${mode === "cash_in" ? "Cash In" : "Expense"} category activity today`}
          description={`Categories configured for ${mode === "cash_in" ? "Cash In" : "Expenses"} have zero recorded transactions for today's business date.`}
        />
      ) : (
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="divide-y divide-[var(--border)]/60">
              {visibleCategories.map((cat) => {
                const totalPaise =
                  mode === "cash_in"
                    ? cat.cashInTotalPaise
                    : cat.expenseTotalPaise;
                const entryCount =
                  mode === "cash_in" ? cat.cashInCount : cat.expenseCount;

                return (
                  <div
                    key={cat.categoryId}
                    className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-[var(--foreground)]">
                          {cat.categoryName}
                        </span>
                        <Badge variant="neutral" className="text-[10px]">
                          {cat.departmentName}
                        </Badge>
                        {cat.isProvisional ? (
                          <Badge variant="warning" className="text-[10px]">
                            Provisional
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {entryCount}{" "}
                        {entryCount === 1 ? "ledger entry" : "ledger entries"}
                        {mode === "cash_in" && cat.consolidatedSalesCount > 0
                          ? ` · ${cat.consolidatedSalesCount} consolidated batch receipts`
                          : ""}
                      </p>
                    </div>

                    <AmountDisplay
                      paise={totalPaise}
                      tone={
                        totalPaise === 0
                          ? "muted"
                          : mode === "cash_in"
                            ? "positive"
                            : "negative"
                      }
                      showPlus={mode === "cash_in" && totalPaise > 0}
                      size="md"
                      className="shrink-0"
                    />
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
