"use client";

import * as React from "react";
import { Power } from "lucide-react";
import { Field, FormDialog } from "@/components/shared";
import { Button, ChoiceGroup, Input, Label } from "@/components/ui";
import { fieldErrors } from "@/lib/field-errors";
import { categoryManagementService } from "@/services";
import { toast } from "@/stores";
import { createCategoryContract, updateCategoryContract } from "@shared/contracts/category";
import type { CategoryDirectoryEntry, CategoryManagementWorkspaceData, CategoryUsageOption } from "@shared/types/catalog";

export const USAGE_LABEL: Record<CategoryUsageOption, string> = { cash_in: "Cash In", expense: "Expense", both: "Cash In and Expense" };

const people = (count: number) => `${count} staff`;

interface CategoryDialogProps {
  workspace: CategoryManagementWorkspaceData;
  /** Left out for a new category. */
  category?: CategoryDirectoryEntry;
  onClose: () => void;
  onSwitch?: () => void;
}

export function CategoryDialog({ workspace, category, onClose, onSwitch }: CategoryDialogProps) {
  const departments = workspace.departments.filter((item) => item.active);
  const [start] = React.useState(() => ({
    name: category?.name ?? "",
    departmentId: category?.departmentId ?? (departments.length === 1 ? departments[0].id : ""),
    usage: category?.usage ?? ("" as CategoryUsageOption | ""),
    catalogRevision: workspace.catalogRevision,
  }));
  const [values, setValues] = React.useState(start);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const change = (next: Partial<typeof start>) => {
    setValues((current) => ({ ...current, ...next }));
    setErrors({});
  };
  const dropped = category && category.assignedStaffCount > 0 ? category.allowedTransactionTypes.find((type) => values.usage !== "both" && values.usage !== type) : undefined;

  async function save() {
    const details = { name: values.name, departmentId: values.departmentId, usage: values.usage as CategoryUsageOption };
    const updated = { ...details, confirmedAccessImpact: Boolean(dropped), expectedCatalogRevision: values.catalogRevision };
    const check = category ? updateCategoryContract.safeParse(updated) : createCategoryContract.safeParse(details);
    if (!check.success) {
      setErrors(fieldErrors(check.error));
      return false;
    }
    const result = category ? await categoryManagementService.updateCategory({ categoryId: category.id, ...updated }) : await categoryManagementService.createCategory({ ...details, active: true });
    if (!result.ok) {
      if ((result.error.code as string) !== "duplicate_category") return result.error.message;
      setErrors({ name: result.error.message });
      return false;
    }
    toast({
      variant: "success",
      title: category ? "Category saved" : "Category added",
      description: category ? undefined : "You can use it now. Staff can once you allow it for them in Staff.",
    });
    return null;
  }

  return (
    <FormDialog title={category ? category.name : "Add category"} description={category ? `${category.departmentName} · ${category.historicalTransactionCount} entries` : undefined} submitLabel={category ? "Save" : "Add category"} dirty={values !== start} onSubmit={save} onClose={onClose}>
      <Field id="category-name" label="Name" required error={errors.name} hint={category ? "Earlier entries keep the name they were saved with." : undefined}>
        <Input autoComplete="off" maxLength={80} placeholder="e.g. Consultation" value={values.name} onChange={(event) => change({ name: event.target.value })} />
      </Field>
      {category ? null : (
        <div className="space-y-2.5">
          <Label id="category-department" required>
            Department
          </Label>
          <ChoiceGroup aria-labelledby="category-department" value={values.departmentId} onValueChange={(departmentId) => change({ departmentId })} choices={departments.map((item) => ({ value: item.id, label: item.name }))} />
          {errors.departmentId ? (
            <p role="alert" className="text-xs font-medium text-[var(--destructive)]">
              Choose a department.
            </p>
          ) : null}
        </div>
      )}
      <div className="space-y-2.5">
        <Label id="category-usage" required>
          Used for
        </Label>
        <ChoiceGroup
          aria-labelledby="category-usage"
          className="sm:grid-cols-3"
          value={values.usage}
          onValueChange={(usage) => change({ usage: usage as CategoryUsageOption })}
          choices={(Object.keys(USAGE_LABEL) as CategoryUsageOption[]).map((usage) => ({ value: usage, label: USAGE_LABEL[usage] }))}
        />
        {errors.usage ? (
          <p role="alert" className="text-xs font-medium text-[var(--destructive)]">
            {errors.usage}
          </p>
        ) : dropped ? (
          <p className="text-xs text-[var(--warning)]">
            {people(category?.assignedStaffCount ?? 0)} will no longer be able to record {USAGE_LABEL[dropped]} here.
          </p>
        ) : null}
      </div>
      {category ? (
        <Button variant="secondary" className={category.active ? "text-[var(--destructive)]" : undefined} onClick={onSwitch}>
          <Power aria-hidden="true" />
          <span>{category.active ? "Turn off category" : "Turn on category"}</span>
        </Button>
      ) : null}
    </FormDialog>
  );
}

export function SwitchCategoryDialog({ category, catalogRevision, onClose }: { category: CategoryDirectoryEntry; catalogRevision: number; onClose: () => void }) {
  const stranded = category.staffAtRiskIfDisabledNames;
  async function save() {
    const result = await categoryManagementService.setCategoryActivation({ categoryId: category.id, active: !category.active, confirmed: true, expectedCatalogRevision: catalogRevision });
    if (!result.ok) return result.error.message;
    toast({ variant: "success", title: `${category.name} is ${category.active ? "off" : "on"}` });
    return null;
  }
  return (
    <FormDialog
      title={`Turn ${category.active ? "off" : "on"} ${category.name}?`}
      description={category.active ? "It disappears from new entries. Earlier entries stay, and you can turn it on again." : `It can be used again, also by the ${people(category.assignedStaffCount)} who had it.`}
      submitLabel={category.active ? "Turn off" : "Turn on"}
      destructive={category.active}
      onSubmit={save}
      onClose={onClose}
    >
      {category.active && stranded.length > 0 ? <p className="rounded-[14px] bg-[var(--warning-soft)] p-3.5 text-sm break-words">{stranded.join(", ")} will have nothing left to record. Give them another category in Staff.</p> : null}
    </FormDialog>
  );
}
