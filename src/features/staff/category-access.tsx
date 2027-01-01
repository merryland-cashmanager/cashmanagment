"use client";

import { Checkbox } from "@/components/ui";
import type { Category, StaffCategoryAssignment } from "@shared/types/catalog";

interface CategoryAccessProps {
  /** Categories of the person's department that are on. */
  categories: readonly Category[];
  value: readonly StaffCategoryAssignment[];
  onChange: (next: StaffCategoryAssignment[]) => void;
}

const KINDS = [
  { field: "canCashIn", type: "cash_in", label: "Cash In" },
  { field: "canExpense", type: "expense", label: "Expense" },
] as const;

/** What one person may record, category by category. */
export function CategoryAccess({ categories, value, onChange }: CategoryAccessProps) {
  function toggle(categoryId: string, field: "canCashIn" | "canExpense", allowed: boolean) {
    const current = value.find((item) => item.categoryId === categoryId) ?? { categoryId, canCashIn: false, canExpense: false };
    const next = { ...current, [field]: allowed };
    const others = value.filter((item) => item.categoryId !== categoryId);
    onChange(next.canCashIn || next.canExpense ? [...others, next] : others);
  }

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium text-[var(--foreground)]">Can record</legend>
      {categories.length === 0 ? <p className="text-sm text-[var(--foreground-secondary)]">This department has no categories yet.</p> : null}
      <ul className="divide-y divide-[var(--hairline)]">
        {categories.map((category) => {
          const current = value.find((item) => item.categoryId === category.id);
          return (
            <li key={category.id} className="flex flex-wrap items-center justify-between gap-x-4 py-1.5">
              <span className="min-w-0 text-sm break-words text-[var(--foreground)]">{category.name}</span>
              <span className="ml-auto flex gap-4">
                {KINDS.filter((kind) => category.allowedTransactionTypes.includes(kind.type)).map((kind) => (
                  <label key={kind.field} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                    <Checkbox checked={Boolean(current?.[kind.field])} onCheckedChange={(next) => toggle(category.id, kind.field, next === true)} aria-label={`${category.name}: ${kind.label}`} />
                    {kind.label}
                  </label>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
