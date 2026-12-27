"use client";

import * as React from "react";
import { Eye, EyeOff, KeyRound, UserCheck, UserX } from "lucide-react";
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
import { formatDateTimeIST } from "@/lib/dates";
import type {
  Category,
  Department,
  StaffAccountInput,
  StaffAccountUpdate,
  StaffActivationInput,
  StaffCategoryAssignment,
  StaffDirectoryEntry,
  StaffPasswordResetInput,
} from "@/types";
import { StaffCategoryAssignmentEditor } from "./staff-category-assignment-editor";

interface MutationResult {
  ok: boolean;
  code?: string;
  message?: string;
}

export interface CreateStaffDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  departments: readonly Department[];
  categories: readonly Category[];
  isSubmitting: boolean;
  onSubmit: (input: StaffAccountInput) => Promise<MutationResult>;
}

export function CreateStaffDialog({
  open,
  onOpenChange,
  departments,
  categories,
  isSubmitting,
  onSubmit,
}: CreateStaffDialogProps) {
  const defaultDeptId = departments[0]?.id ?? "dept_wellness";
  const [name, setName] = React.useState("");
  const [username, setUsername] = React.useState("");
  const [initialPassword, setInitialPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showInitialPassword, setShowInitialPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [departmentId, setDepartmentId] = React.useState(defaultDeptId);
  const [assignments, setAssignments] = React.useState<StaffCategoryAssignment[]>([]);
  const [active, setActive] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const resetForm = React.useCallback(() => {
    setName("");
    setUsername("");
    setInitialPassword("");
    setConfirmPassword("");
    setShowInitialPassword(false);
    setShowConfirmPassword(false);
    setDepartmentId(departments[0]?.id ?? "dept_wellness");
    setAssignments([]);
    setActive(true);
    setErrorMessage(null);
  }, [departments]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const handleDepartmentChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    setAssignments([]);
    setErrorMessage(null);
  };

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const result = await onSubmit({
      name,
      username,
      initialPassword,
      confirmPassword,
      departmentId,
      categoryAssignments: assignments,
      active,
    });

    if (result.ok) {
      resetForm();
      onOpenChange(false);
      return;
    }

    setErrorMessage(result.message ?? "Unable to create Staff account.");
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[580px]">
        <DialogHeader>
          <DialogTitle>Create Staff Account</DialogTitle>
          <DialogDescription>
            Provision a fixed-role Staff account with explicit department and category access. Share initial credentials directly with the Staff member outside CashTrack.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleFormSubmit} className="mt-2 space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[16px] bg-[var(--danger-tint)] px-4 py-3 text-sm font-medium text-[var(--danger-text)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="create-staff-name">Full Name</Label>
              <Input
                id="create-staff-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Asha Krishnan"
                maxLength={80}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-staff-username">Username</Label>
              <Input
                id="create-staff-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. staff03"
                maxLength={32}
                autoCapitalize="none"
                autoCorrect="off"
                required
              />
              <p className="text-[11px] text-[var(--foreground-muted)]">
                3–32 chars (letters, numbers, _, -, .). Case-insensitive uniqueness.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="create-staff-password">Initial Password</Label>
              <div className="relative">
                <Input
                  id="create-staff-password"
                  type={showInitialPassword ? "text" : "password"}
                  value={initialPassword}
                  onChange={(e) => setInitialPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="pr-12"
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowInitialPassword((v) => !v)}
                  className="absolute inset-y-0 right-1 my-auto inline-flex size-10 items-center justify-center rounded-[10px] text-[var(--foreground-muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  aria-label={showInitialPassword ? "Hide initial password" : "Show initial password"}
                >
                  {showInitialPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-staff-confirm-password">Confirm Initial Password</Label>
              <div className="relative">
                <Input
                  id="create-staff-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="pr-12"
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  className="absolute inset-y-0 right-1 my-auto inline-flex size-10 items-center justify-center rounded-[10px] text-[var(--foreground-muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                >
                  {showConfirmPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="create-staff-department">Assigned Department</Label>
              <Select value={departmentId} onValueChange={handleDepartmentChange}>
                <SelectTrigger id="create-staff-department" className="min-h-11">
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

            <div className="flex min-h-11 items-center justify-between rounded-[18px] bg-[var(--surface)] px-4 py-2.5 shadow-[var(--shadow-raised-sm)] sm:mt-6">
              <div>
                <p className="text-sm font-medium text-[var(--foreground)]">
                  Account Active
                </p>
                <p className="text-[11px] text-[var(--foreground-muted)]">
                  Fixed Role: Staff (counter access only)
                </p>
              </div>
              <Switch
                checked={active}
                onCheckedChange={setActive}
                aria-label="Initial Staff account active status"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Authorized Categories ({departments.find((d) => d.id === departmentId)?.name ?? "Department"})</Label>
            <StaffCategoryAssignmentEditor
              departmentId={departmentId}
              categories={categories}
              assignments={assignments}
              onChange={setAssignments}
              disabled={isSubmitting}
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
              {isSubmitting ? "Creating Account..." : "Create Staff Account"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface EditStaffDialogProps {
  staff: StaffDirectoryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  departments: readonly Department[];
  categories: readonly Category[];
  catalogRevision: number;
  isSubmitting: boolean;
  onSubmit: (input: StaffAccountUpdate) => Promise<MutationResult>;
}

export function EditStaffDialog({
  staff,
  open,
  onOpenChange,
  departments,
  categories,
  catalogRevision,
  isSubmitting,
  onSubmit,
}: EditStaffDialogProps) {
  const [name, setName] = React.useState(staff?.name ?? "");
  const [username, setUsername] = React.useState(staff?.username ?? "");
  const [departmentId, setDepartmentId] = React.useState(
    staff?.departmentId ?? "",
  );
  const [assignments, setAssignments] = React.useState<
    StaffCategoryAssignment[]
  >(() =>
    staff
      ? staff.assignedCategories
          .filter((c) => c.active && c.departmentId === staff.departmentId)
          .map((c) => ({
            categoryId: c.id,
            canCashIn: c.canCashIn,
            canExpense: c.canExpense,
          }))
      : [],
  );
  const [confirmDepartmentChange, setConfirmDepartmentChange] =
    React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  if (!staff) return null;

  const departmentChanged = departmentId !== staff.departmentId;
  const previousDeptName =
    departments.find((d) => d.id === staff.departmentId)?.name ?? "previous department";
  const nextDeptName =
    departments.find((d) => d.id === departmentId)?.name ?? "selected department";

  const handleDepartmentChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    setAssignments([]);
    setConfirmDepartmentChange(false);
    setErrorMessage(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (departmentChanged && staff.assignedCategories.length > 0 && !confirmDepartmentChange) {
      setErrorMessage(
        `Confirm switching from ${previousDeptName} to ${nextDeptName} and replacing incompatible category assignments.`,
      );
      return;
    }

    const result = await onSubmit({
      userId: staff.id,
      name,
      username,
      departmentId,
      categoryAssignments: assignments,
      confirmDepartmentChange,
      expectedUpdatedAt: staff.updatedAt ?? null,
      expectedCatalogRevision: catalogRevision,
    });

    if (result.ok) {
      onOpenChange(false);
      return;
    }
    setErrorMessage(result.message ?? "Unable to save Staff updates.");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[580px]">
        <DialogHeader>
          <DialogTitle>Edit Staff Details</DialogTitle>
          <DialogDescription>
            Update full name, username, department, or category permissions. Historical transactions keep their recorded Staff ID and transaction-time attribution.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[16px] bg-[var(--danger-tint)] px-4 py-3 text-sm font-medium text-[var(--danger-text)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-staff-name">Full Name</Label>
              <Input
                id="edit-staff-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-staff-username">Username</Label>
              <Input
                id="edit-staff-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={32}
                autoCapitalize="none"
                autoCorrect="off"
                required
              />
              {username.trim() !== staff.username ? (
                <p className="text-[11px] font-medium text-[var(--warning)]">
                  Changing username invalidates active Staff sessions on next verification.
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-staff-department">Assigned Department</Label>
            <Select value={departmentId} onValueChange={handleDepartmentChange}>
              <SelectTrigger id="edit-staff-department" className="min-h-11">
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

          {departmentChanged ? (
            <div className="rounded-[18px] bg-[var(--warning-tint)] px-4 py-3 text-sm text-[var(--foreground)]">
              <p className="font-semibold">Department Reassignment Warning</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--foreground-muted)]">
                Switching from <strong>{previousDeptName}</strong> to{" "}
                <strong>{nextDeptName}</strong> removes previous department category access, invalidates active Staff sessions, and preserves historical {previousDeptName} transaction ownership.
              </p>
              {staff.assignedCategories.length > 0 ? (
                <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-medium">
                  <Checkbox
                    checked={confirmDepartmentChange}
                    onCheckedChange={(val) => setConfirmDepartmentChange(val === true)}
                  />
                  <span>
                    I confirm clearing previous department assignments and updating this Staff account.
                  </span>
                </label>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label>Authorized Categories ({nextDeptName})</Label>
            <StaffCategoryAssignmentEditor
              departmentId={departmentId}
              categories={categories}
              assignments={assignments}
              dormantAssignments={staff.assignedCategories}
              onChange={setAssignments}
              disabled={isSubmitting}
            />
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
              type="submit"
              variant="primary"
              className="min-h-11"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Saving..." : "Save Staff Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface ResetStaffPasswordDialogProps {
  staff: StaffDirectoryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogRevision: number;
  isSubmitting: boolean;
  onSubmit: (input: StaffPasswordResetInput) => Promise<MutationResult>;
}

export function ResetStaffPasswordDialog({
  staff,
  open,
  onOpenChange,
  catalogRevision,
  isSubmitting,
  onSubmit,
}: ResetStaffPasswordDialogProps) {
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [confirmed, setConfirmed] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const resetInputs = React.useCallback(() => {
    setNewPassword("");
    setConfirmPassword("");
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setConfirmed(false);
    setErrorMessage(null);
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) resetInputs();
    onOpenChange(nextOpen);
  };

  if (!staff) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const result = await onSubmit({
      userId: staff.id,
      newPassword,
      confirmPassword,
      confirmed,
      expectedCatalogRevision: catalogRevision,
    });

    if (result.ok) {
      resetInputs();
      onOpenChange(false);
      return;
    }
    setErrorMessage(result.message ?? "Unable to reset Staff password.");
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-[var(--primary)]" aria-hidden="true" />
            <span>Reset Staff Password</span>
          </DialogTitle>
          <DialogDescription>
            Set a new password for {staff.name} (@{staff.username}). Existing Staff sessions are invalidated immediately; financial balances and history are unchanged.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          <div className="rounded-[16px] bg-[var(--background)] px-4 py-3 text-sm shadow-[var(--shadow-inset-sm)]">
            <p className="font-semibold text-[var(--foreground)]">{staff.name}</p>
            <p className="text-xs text-[var(--foreground-muted)]">
              Username: @{staff.username} · {staff.departmentName}
            </p>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[16px] bg-[var(--danger-tint)] px-4 py-3 text-sm font-medium text-[var(--danger-text)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="reset-new-password">New Password</Label>
            <div className="relative">
              <Input
                id="reset-new-password"
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="pr-12"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                className="absolute inset-y-0 right-1 my-auto inline-flex size-10 items-center justify-center rounded-[10px] text-[var(--foreground-muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                aria-label={showNewPassword ? "Hide new password" : "Show new password"}
              >
                {showNewPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-confirm-password">Confirm New Password</Label>
            <div className="relative">
              <Input
                id="reset-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="pr-12"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                className="absolute inset-y-0 right-1 my-auto inline-flex size-10 items-center justify-center rounded-[10px] text-[var(--foreground-muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"}
              >
                {showConfirmPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[16px] bg-[var(--warning-tint)] px-3.5 py-2.5 text-xs font-medium text-[var(--foreground)]">
            <Checkbox
              checked={confirmed}
              onCheckedChange={(val) => setConfirmed(val === true)}
            />
            <span>
              I confirm resetting @{staff.username}&apos;s password. Prior passwords and active sessions will stop working immediately.
            </span>
          </label>

          <DialogFooter className="gap-2 pt-1">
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
              disabled={isSubmitting || !confirmed}
            >
              {isSubmitting ? "Resetting..." : "Confirm Password Reset"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface StaffDetailDialogProps {
  staff: StaffDirectoryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (staff: StaffDirectoryEntry) => void;
  onResetPassword: (staff: StaffDirectoryEntry) => void;
  onToggleActivation: (staff: StaffDirectoryEntry) => void;
}

export function StaffDetailDialog({
  staff,
  open,
  onOpenChange,
  onEdit,
  onResetPassword,
  onToggleActivation,
}: StaffDetailDialogProps) {
  if (!staff) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{staff.name}</DialogTitle>
          <DialogDescription>
            @{staff.username} · Fixed Staff Role · {staff.departmentName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={staff.active ? "success" : "destructive"}>
              {staff.active ? "Active Account" : "Inactive Account"}
            </Badge>
            <Badge variant="outline">{staff.departmentName}</Badge>
            <Badge variant="outline">
              {staff.historicalTransactionCount} Recorded Tx
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-2 rounded-[18px] bg-[var(--background)] px-4 py-3 text-xs shadow-[var(--shadow-inset-sm)] sm:grid-cols-2">
            <div>
              <p className="text-[var(--foreground-muted)]">User ID</p>
              <p className="font-mono font-medium text-[var(--foreground)]">{staff.id}</p>
            </div>
            <div>
              <p className="text-[var(--foreground-muted)]">Session Revision</p>
              <p className="font-medium text-[var(--foreground)]">v{staff.sessionVersion}</p>
            </div>
            <div>
              <p className="text-[var(--foreground-muted)]">Created</p>
              <p className="font-medium text-[var(--foreground)]">
                {staff.createdAt ? formatDateTimeIST(staff.createdAt) : "Initial clinic seed account"}
              </p>
            </div>
            <div>
              <p className="text-[var(--foreground-muted)]">Last Updated</p>
              <p className="font-medium text-[var(--foreground)]">
                {staff.updatedAt ? formatDateTimeIST(staff.updatedAt) : "Not modified"}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[var(--foreground-muted)]">
              Assigned Categories
            </p>
            {staff.assignedCategories.length === 0 ? (
              <p className="rounded-[14px] bg-[var(--warning-tint)] px-3 py-2 text-xs text-[var(--foreground)]">
                No categories currently assigned.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {staff.assignedCategories.map((cat) => (
                  <span
                    key={cat.id}
                    className="inline-flex items-center gap-1.5 rounded-[12px] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] shadow-[var(--shadow-raised-sm)]"
                  >
                    <span>{cat.name}</span>
                    {!cat.active ? (
                      <span className="text-[var(--danger-text)]">(Inactive)</span>
                    ) : null}
                    <span className="text-[var(--foreground-muted)]">
                      ({[
                        cat.canCashIn ? "Cash In" : null,
                        cat.canExpense ? "Expense" : null,
                      ]
                        .filter(Boolean)
                        .join(" + ")})
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            className="min-h-11"
            onClick={() => {
              onOpenChange(false);
              onEdit(staff);
            }}
          >
            Edit Details
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="min-h-11"
            onClick={() => {
              onOpenChange(false);
              onResetPassword(staff);
            }}
          >
            Reset Password
          </Button>
          <Button
            type="button"
            variant={staff.active ? "destructive" : "primary"}
            className="min-h-11"
            onClick={() => {
              onOpenChange(false);
              onToggleActivation(staff);
            }}
          >
            {staff.active ? (
              <>
                <UserX className="mr-1.5 size-4" aria-hidden="true" />
                Deactivate
              </>
            ) : (
              <>
                <UserCheck className="mr-1.5 size-4" aria-hidden="true" />
                Reactivate
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface StaffActivationConfirmDialogProps {
  staff: StaffDirectoryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogRevision: number;
  onConfirm: (input: StaffActivationInput) => Promise<MutationResult>;
}

export function StaffActivationConfirmDialog({
  staff,
  open,
  onOpenChange,
  catalogRevision,
  onConfirm,
}: StaffActivationConfirmDialogProps) {
  if (!staff) return null;
  const nextActive = !staff.active;

  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={onOpenChange}
      destructive={!nextActive}
      title={
        nextActive
          ? `Reactivate ${staff.name}?`
          : `Deactivate ${staff.name}?`
      }
      description={
        nextActive
          ? `Reactivate @${staff.username} (${staff.departmentName})? The original user ID (${staff.id}) and historical records remain intact, and the user can sign in with their current password. Previously invalidated sessions are not automatically restored.`
          : `Deactivate @${staff.username} (${staff.departmentName})? Login, new Cash In entries, new Expenses, closing submissions, and correction requests will be blocked immediately while all ${staff.historicalTransactionCount} historical financial record(s) remain intact.`
      }
      confirmLabel={nextActive ? "Reactivate Account" : "Deactivate Account"}
      onConfirm={async () => {
        const res = await onConfirm({
          userId: staff.id,
          active: nextActive,
          confirmed: true,
          expectedCatalogRevision: catalogRevision,
        });
        if (res.ok) {
          onOpenChange(false);
        }
      }}
    />
  );
}
