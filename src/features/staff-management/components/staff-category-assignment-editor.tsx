"use client";

import * as React from "react";
import { Badge, Checkbox } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { AssignedCategorySummary, Category, StaffCategoryAssignment } from "@shared/types/catalog";

export interface StaffCategoryAssignmentEditorProps {
  departmentId: string;
  categories: readonly Category[];
  assignments: readonly StaffCategoryAssignment[];
  dormantAssignments?: readonly AssignedCategorySummary[];
  onChange: (nextAssignments: StaffCategoryAssignment[]) => void;
  disabled?: boolean;
}

export function StaffCategoryAssignmentEditor({
  departmentId,
  categories,
  assignments,
  dormantAssignments = [],
  onChange,
  disabled = false,
}: StaffCategoryAssignmentEditorProps) {
  const activeDeptCategories = React.useMemo(
    () =>
      categories.filter(
        (cat) => cat.departmentId === departmentId && cat.active,
      ),
    [categories, departmentId],
  );

  const inactiveSameDept = React.useMemo(
    () =>
      dormantAssignments.filter(
        (cat) => !cat.active && cat.departmentId === departmentId,
      ),
    [dormantAssignments, departmentId],
  );

  const assignmentMap = React.useMemo(
    () => new Map(assignments.map((item) => [item.categoryId, item])),
    [assignments],
  );

  const handleToggle = (
    cat: Category,
    field: "canCashIn" | "canExpense",
    checked: boolean,
  ) => {
    const current = assignmentMap.get(cat.id) ?? {
      categoryId: cat.id,
      canCashIn: false,
      canExpense: false,
    };
    const updated: StaffCategoryAssignment = {
      categoryId: cat.id,
      canCashIn:
        field === "canCashIn"
          ? checked && cat.allowedTransactionTypes.includes("cash_in")
          : current.canCashIn,
      canExpense:
        field === "canExpense"
          ? checked && cat.allowedTransactionTypes.includes("expense")
          : current.canExpense,
    };

    const others = assignments.filter((a) => a.categoryId !== cat.id);
    if (!updated.canCashIn && !updated.canExpense) {
      onChange(others);
    } else {
      onChange([...others, updated]);
    }
  };

  if (activeDeptCategories.length === 0) {
    return (
      <div className="rounded-[18px] bg-[var(--background)] px-4 py-3 text-sm text-[var(--muted-foreground)] shadow-[var(--shadow-recessed-sm)]">
        No active categories are currently enabled in this department.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2.5">
        {activeDeptCategories.map((cat) => {
          const current = assignmentMap.get(cat.id);
          const allowsCashIn = cat.allowedTransactionTypes.includes("cash_in");
          const allowsExpense = cat.allowedTransactionTypes.includes("expense");
          const canCashIn = Boolean(current?.canCashIn && allowsCashIn);
          const canExpense = Boolean(current?.canExpense && allowsExpense);

          return (
            <div
              key={cat.id}
              className={cn(
                "flex flex-col gap-3 rounded-[18px] border border-white/60 bg-[var(--surface)] px-4 py-3",
                "shadow-[var(--shadow-raised-sm)] sm:flex-row sm:items-center sm:justify-between",
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--foreground)]">
                    {cat.name}
                  </span>
                  {cat.isProvisional ? (
                    <Badge variant="warning">Provisional</Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  Permitted usage:{" "}
                  {allowsCashIn && allowsExpense
                    ? "Cash In & Expense"
                    : allowsCashIn
                      ? "Cash In only"
                      : "Expense only"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {allowsCashIn ? (
                  <label
                    className={cn(
                      "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[14px] px-3 py-1.5 text-sm font-medium",
                      canCashIn
                        ? "bg-[var(--background)] text-[var(--primary)] shadow-[var(--shadow-selected)]"
                        : "bg-[var(--surface)] text-[var(--foreground)] shadow-[var(--shadow-raised-sm)]",
                      disabled && "cursor-not-allowed opacity-60",
                    )}
                  >
                    <Checkbox
                      checked={canCashIn}
                      disabled={disabled}
                      onCheckedChange={(value) =>
                        handleToggle(cat, "canCashIn", value === true)
                      }
                      aria-label={`${cat.name} Cash In access`}
                    />
                    <span>Cash In</span>
                  </label>
                ) : null}

                {allowsExpense ? (
                  <label
                    className={cn(
                      "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[14px] px-3 py-1.5 text-sm font-medium",
                      canExpense
                        ? "bg-[var(--background)] text-[var(--primary)] shadow-[var(--shadow-selected)]"
                        : "bg-[var(--surface)] text-[var(--foreground)] shadow-[var(--shadow-raised-sm)]",
                      disabled && "cursor-not-allowed opacity-60",
                    )}
                  >
                    <Checkbox
                      checked={canExpense}
                      disabled={disabled}
                      onCheckedChange={(value) =>
                        handleToggle(cat, "canExpense", value === true)
                      }
                      aria-label={`${cat.name} Expense access`}
                    />
                    <span>Expense</span>
                  </label>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {assignments.length === 0 ? (
        <p className="rounded-[14px] bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs text-[var(--foreground)]">
          No active categories selected yet. This Staff member will see an unavailable category notice until at least one active category is assigned.
        </p>
      ) : null}

      {inactiveSameDept.length > 0 ? (
        <div className="rounded-[16px] bg-[var(--background)] px-3.5 py-2.5 text-xs text-[var(--muted-foreground)] shadow-[var(--shadow-recessed-sm)]">
          <span className="font-semibold text-[var(--foreground)]">
            Dormant inactive assignments preserved:{" "}
          </span>
          {inactiveSameDept.map((cat) => cat.name).join(", ")} (remains inactive until reactivated in Category Management).
        </div>
      ) : null}
    </div>
  );
}
