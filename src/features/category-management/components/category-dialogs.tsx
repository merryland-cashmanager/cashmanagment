"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { ConfirmActionDialog } from "@/components/shared";
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@/components/ui";
import type {
  CategoryActivationInput,
  CategoryCreateInput,
  CategoryDirectoryEntry,
  CategoryUpdateInput,
  CategoryUsageOption,
  Department,
} from "@/types";

interface MutationResult {
  ok: boolean;
  code?: string;
  message?: string;
}

const USAGE_LABELS: Record<CategoryUsageOption, string> = {
  cash_in: "Cash In only",
  expense: "Expense only",
  both: "Cash In & Expense",
};

export interface CreateCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  departments: readonly Department[];
  isSubmitting: boolean;
  onSubmit: (input: CategoryCreateInput) => Promise<MutationResult>;
}

export function CreateCategoryDialog({
  open,
  onOpenChange,
  departments,
  isSubmitting,
  onSubmit,
}: CreateCategoryDialogProps) {
  const [name, setName] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState(
    departments[0]?.id ?? "dept_wellness",
  );
  const [usage, setUsage] = React.useState<CategoryUsageOption>("cash_in");
  const [active, setActive] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = React.useState(false);

  const resetForm = React.useCallback(() => {
    setName("");
    setDepartmentId(departments[0]?.id ?? "dept_wellness");
    setUsage("cash_in");
    setActive(true);
    setErrorMessage(null);
  }, [departments]);

  const close = () => {
    resetForm();
    onOpenChange(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) onOpenChange(true);
    else if (name) setDiscardOpen(true);
    else close();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const res = await onSubmit({
      name,
      departmentId,
      usage,
      active,
    });
    if (res.ok) {
      resetForm();
      onOpenChange(false);
      return;
    }
    setErrorMessage(res.message ?? "Unable to create category.");
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Add Transaction Category</DialogTitle>
          <DialogDescription>
            Staff can use a new category only after you allow it for them on the Staff page.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[16px] bg-[var(--destructive-soft)] px-4 py-3 text-sm font-medium text-[var(--destructive)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="create-cat-name">Category Name</Label>
            <Input
              id="create-cat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Consultation"
              maxLength={80}
              required
            />
            <p className="text-xs text-[var(--muted-foreground)]">
              Up to 80 characters. Case-insensitive uniqueness is enforced within each department.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="create-cat-dept">Department</Label>
              <Select value={departmentId} onValueChange={setDepartmentId}>
                <SelectTrigger id="create-cat-dept" className="min-h-11">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {departments
                    .filter((d) => d.active)
                    .map((dept) => (
                      <SelectItem key={dept.id} value={dept.id}>
                        {dept.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-cat-usage">Permitted Usage</Label>
              <Select
                value={usage}
                onValueChange={(v) => setUsage(v as CategoryUsageOption)}
              >
                <SelectTrigger id="create-cat-usage" className="min-h-11">
                  <SelectValue placeholder="Select usage" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash_in">Cash In only</SelectItem>
                  <SelectItem value="expense">Expense only</SelectItem>
                  <SelectItem value="both">Cash In &amp; Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex min-h-11 items-center justify-between rounded-[18px] bg-[var(--surface)] px-4 py-2.5 shadow-[var(--shadow-raised-sm)]">
            <div>
              <p className="text-sm font-medium text-[var(--foreground)]">
                Category Active
              </p>
              <p className="text-xs text-[var(--muted-foreground)]">
                Only active assigned categories appear in Cash In and Expense forms.
              </p>
            </div>
            <Switch
              checked={active}
              onCheckedChange={setActive}
              aria-label="Category initial active status"
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="min-h-11"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Creating..." : "Create Category"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      <ConfirmActionDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Discard this new category?"
        description="What you have typed will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={close}
      />
    </Dialog>
  );
}

export interface EditCategoryDialogProps {
  category: CategoryDirectoryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogRevision: number;
  isSubmitting: boolean;
  onSubmit: (input: CategoryUpdateInput) => Promise<MutationResult>;
}

export function EditCategoryDialog({
  category,
  open,
  onOpenChange,
  catalogRevision,
  isSubmitting,
  onSubmit,
}: EditCategoryDialogProps) {
  const [name, setName] = React.useState(category?.name ?? "");
  const [usage, setUsage] = React.useState<CategoryUsageOption>(
    category?.usage ?? "cash_in",
  );
  const [confirmedImpact, setConfirmedImpact] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  if (!category) return null;

  const dropsCashIn =
    category.allowedTransactionTypes.includes("cash_in") && usage === "expense";
  const dropsExpense =
    category.allowedTransactionTypes.includes("expense") && usage === "cash_in";
  const restrictsAccess =
    (dropsCashIn || dropsExpense) && category.assignedStaffCount > 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (restrictsAccess && !confirmedImpact) {
      setErrorMessage(
        "Confirm removing Staff operational access caused by narrowing transaction usage.",
      );
      return;
    }

    const res = await onSubmit({
      categoryId: category.id,
      name,
      departmentId: category.departmentId,
      usage,
      confirmedAccessImpact: confirmedImpact,
      expectedCatalogRevision: catalogRevision,
    });
    if (res.ok) {
      onOpenChange(false);
      return;
    }
    setErrorMessage(res.message ?? "Unable to update category.");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Edit Category</DialogTitle>
          <DialogDescription>
            Update category display name or allowed transaction usage. Existing historical transactions retain their recorded category name ({category.id}).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[16px] bg-[var(--destructive-soft)] px-4 py-3 text-sm font-medium text-[var(--destructive)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[var(--background)] px-4 py-3 text-xs shadow-[var(--shadow-recessed-sm)]">
            <div>
              <span className="text-[var(--muted-foreground)]">Department (locked): </span>
              <strong className="text-[var(--foreground)]">
                {category.departmentName}
              </strong>
            </div>
            <Badge variant="outline">
              {category.historicalTransactionCount} historical entries
            </Badge>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-cat-name">Category Display Name</Label>
            <Input
              id="edit-cat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-cat-usage">Permitted Transaction Usage</Label>
            <Select
              value={usage}
              onValueChange={(v) => {
                setUsage(v as CategoryUsageOption);
                setConfirmedImpact(false);
              }}
            >
              <SelectTrigger id="edit-cat-usage" className="min-h-11">
                <SelectValue placeholder="Select usage" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash_in">Cash In only</SelectItem>
                <SelectItem value="expense">Expense only</SelectItem>
                <SelectItem value="both">Cash In &amp; Expense</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-[var(--muted-foreground)]">
              Current setting: {USAGE_LABELS[category.usage]}. Applies to future entries only.
            </p>
          </div>

          {restrictsAccess ? (
            <div className="rounded-[18px] bg-[var(--warning-soft)] px-4 py-3 text-xs text-[var(--foreground)]">
              <p className="font-semibold">Staff Operational Impact Warning</p>
              <p className="mt-1 leading-relaxed text-[var(--muted-foreground)]">
                Removing {dropsCashIn ? "Cash In" : "Expense"} usage affects{" "}
                <strong>{category.assignedStaffCount} assigned Staff account(s)</strong> for new transactions, while preserving existing historical records.
              </p>
              <label className="mt-2.5 flex min-h-11 cursor-pointer items-center gap-2 font-medium">
                <Checkbox
                  checked={confirmedImpact}
                  onCheckedChange={(v) => setConfirmedImpact(v === true)}
                />
                <span>Confirm restricting category transaction usage</span>
              </label>
            </div>
          ) : null}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="min-h-11"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Saving..." : "Save Category Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface CategoryActivationDialogProps {
  category: CategoryDirectoryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogRevision: number;
  isSubmitting: boolean;
  onConfirm: (input: CategoryActivationInput) => Promise<MutationResult>;
}

export function CategoryActivationDialog({
  category,
  open,
  onOpenChange,
  catalogRevision,
  isSubmitting,
  onConfirm,
}: CategoryActivationDialogProps) {
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  if (!category) return null;
  const nextActive = !category.active;

  const handleConfirm = async () => {
    setErrorMessage(null);
    const res = await onConfirm({
      categoryId: category.id,
      active: nextActive,
      confirmed: true,
      expectedCatalogRevision: catalogRevision,
    });
    if (res.ok) {
      onOpenChange(false);
      return;
    }
    setErrorMessage(res.message ?? "Unable to update category status.");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>
            {nextActive
              ? `Reactivate "${category.name}"?`
              : `Deactivate "${category.name}"?`}
          </DialogTitle>
          <DialogDescription>
            {nextActive
              ? `Reactivate "${category.name}" in ${category.departmentName}? Dormant Staff assignments (${category.assignedStaffCount}) become usable again.`
              : `Deactivate "${category.name}" in ${category.departmentName}? It will immediately disappear from new Cash In and Expense forms while historical records and ${category.assignedStaffCount} dormant Staff assignment(s) remain preserved.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[16px] bg-[var(--destructive-soft)] px-4 py-3 text-sm font-medium text-[var(--destructive)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="rounded-[16px] bg-[var(--background)] px-4 py-3 shadow-[var(--shadow-recessed-sm)]">
            <p className="text-[var(--foreground)]">
              Affected Staff Assignments: <strong>{category.assignedStaffCount}</strong> · Historical Records:{" "}
              <strong>{category.historicalTransactionCount}</strong>
            </p>
          </div>

          {!nextActive && category.staffAtRiskIfDisabledNames.length > 0 ? (
            <div className="flex items-start gap-2.5 rounded-[18px] bg-[var(--warning-soft)] px-4 py-3 text-[var(--foreground)]">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Staff Category Coverage Warning</p>
                <p className="mt-0.5 leading-relaxed text-[var(--muted-foreground)]">
                  Deactivating this category leaves{" "}
                  <strong>{category.staffAtRiskIfDisabledNames.join(", ")}</strong> without any usable active category for Cash In or Expense. CashTrack will not silently auto-assign replacements.
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            className="min-h-11"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={nextActive ? "primary" : "destructive"}
            className="min-h-11"
            onClick={() => void handleConfirm()}
            disabled={isSubmitting}
          >
            {isSubmitting
              ? "Updating..."
              : nextActive
                ? "Reactivate Category"
                : "Deactivate Category"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
