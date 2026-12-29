import * as React from "react";
import { Tag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AssignedCategorySummary } from "@shared/types/catalog";

export interface AssignedCategoriesCardProps {
  departmentName: string | null;
  categories: readonly AssignedCategorySummary[];
}

export function AssignedCategoriesCard({
  departmentName,
  categories,
}: AssignedCategoriesCardProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-[10px] bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-raised-sm)]">
              <Tag className="size-4" aria-hidden="true" />
            </div>
            <CardTitle className="text-base">Assigned Categories</CardTitle>
          </div>
          {departmentName ? (
            <span className="text-xs font-medium text-[var(--foreground-secondary)]">
              {departmentName}
            </span>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-2.5">
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => {
            const permissionsLabel = [
              category.canCashIn ? "Cash In" : null,
              category.canExpense ? "Expense" : null,
            ]
              .filter(Boolean)
              .join(" & ");

            return (
              <div
                key={category.id}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] bg-[var(--surface)] px-3 py-1.5 text-xs shadow-[var(--shadow-recessed-sm)]"
              >
                <span className="font-semibold text-[var(--foreground)]">
                  {category.name}
                </span>
                <span className="text-[var(--foreground-secondary)]">
                  {permissionsLabel}
                </span>
                {category.isProvisional ? (
                  <Badge variant="warning" className="px-1.5 py-0.5 text-xs">
                    Provisional
                  </Badge>
                ) : null}
              </div>
            );
          })}
        </div>

        {categories.some((c) => c.isProvisional) ? (
          <p className="text-xs text-[var(--muted-foreground)]">
            Provisional pharmacy expense categories remain pending final Owner /
            Admin confirmation.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
