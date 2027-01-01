"use client";

import * as React from "react";
import { KeyRound, Power } from "lucide-react";
import { Details, Field, FormDialog } from "@/components/shared";
import { Button, ChoiceGroup, Input, Label, PasswordInput, Switch } from "@/components/ui";
import { fieldErrors } from "@/lib/field-errors";
import { staffManagementService } from "@/services";
import { toast } from "@/stores";
import { createStaffContract, resetPasswordContract, updateStaffContract } from "@shared/contracts/staff";
import type { StaffCategoryAssignment, StaffDirectoryEntry, StaffManagementWorkspaceData } from "@shared/types/catalog";
import { PASSWORD_MIN_LENGTH } from "@shared/utils/access-rules";
import { formatDateTimeIST } from "@shared/utils/dates";
import { CategoryAccess } from "./category-access";

interface StaffDialogProps {
  workspace: StaffManagementWorkspaceData;
  /** Left out for a new person. */
  staff?: StaffDirectoryEntry;
  onClose: () => void;
  onResetPassword?: () => void;
  onSwitch?: () => void;
}

const accessOf = (staff: StaffDirectoryEntry | undefined): StaffCategoryAssignment[] =>
  (staff?.assignedCategories ?? [])
    .filter((item) => item.active && item.departmentId === staff?.departmentId)
    .map((item) => ({ categoryId: item.id, canCashIn: item.canCashIn, canExpense: item.canExpense }));

/** Adds a person, or changes what they are called and may record. */
export function StaffDialog({ workspace, staff, onClose, onResetPassword, onSwitch }: StaffDialogProps) {
  const departments = workspace.departments.filter((item) => item.active);
  const [start] = React.useState(() => ({
    name: staff?.name ?? "",
    username: staff?.username ?? "",
    password: "",
    confirmPassword: "",
    active: true,
    departmentId: staff?.departmentId ?? (departments.length === 1 ? departments[0].id : ""),
    access: accessOf(staff),
    // What was on screen when it opened: if it changed since, the server refuses instead of overwriting.
    catalogRevision: workspace.catalogRevision,
  }));
  const [values, setValues] = React.useState(start);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const change = (next: Partial<typeof start>) => {
    setValues((current) => ({ ...current, ...next }));
    setErrors({});
  };
  const moved = Boolean(staff && values.departmentId !== staff.departmentId);

  async function save() {
    const details = { name: values.name, username: values.username, departmentId: values.departmentId, categoryAssignments: values.access };
    const created = { ...details, initialPassword: values.password, confirmPassword: values.confirmPassword, active: values.active };
    const updated = { ...details, confirmDepartmentChange: moved, expectedUpdatedAt: staff?.updatedAt ?? null, expectedCatalogRevision: values.catalogRevision };
    const check = staff ? updateStaffContract.safeParse(updated) : createStaffContract.safeParse(created);
    if (!check.success) {
      setErrors(fieldErrors(check.error));
      return false;
    }
    const result = staff ? await staffManagementService.updateStaffAccount({ userId: staff.id, ...updated }) : await staffManagementService.createStaffAccount(created);
    if (!result.ok) {
      if ((result.error.code as string) !== "duplicate_username") return result.error.message;
      setErrors({ username: result.error.message });
      return false;
    }
    toast({
      variant: "success",
      title: staff ? "Staff details saved" : values.active ? `${values.name.trim()} can now sign in` : `${values.name.trim()} is added, with the account off`,
      description: staff || !values.active ? undefined : `Tell them their username, ${values.username.trim()}, and the password.`,
    });
    return null;
  }

  return (
    <FormDialog title={staff ? staff.name : "Add staff"} submitLabel={staff ? "Save" : "Add staff"} dirty={values !== start} onSubmit={save} onClose={onClose}>
      <Field id="staff-name" label="Full name" required error={errors.name}>
        <Input autoComplete="off" maxLength={80} value={values.name} onChange={(event) => change({ name: event.target.value })} />
      </Field>
      <Field id="staff-username" label="Username" required error={errors.username} hint={staff && values.username.trim() !== staff.username ? "They will have to sign in again." : "Letters, numbers, dots and dashes. Used to sign in."}>
        <Input autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={32} value={values.username} onChange={(event) => change({ username: event.target.value })} />
      </Field>
      {staff ? null : (
        <Field id="staff-password" label="Password" required error={errors.initialPassword} hint={`At least ${PASSWORD_MIN_LENGTH} characters. They can change it later.`}>
          <PasswordInput autoComplete="new-password" value={values.password} onChange={(event) => change({ password: event.target.value })} />
        </Field>
      )}
      {staff ? null : (
        <Field id="staff-confirm" label="Password again" required error={errors.confirmPassword}>
          <PasswordInput autoComplete="new-password" toggleLabel="password again" value={values.confirmPassword} onChange={(event) => change({ confirmPassword: event.target.value })} />
        </Field>
      )}
      <div className="space-y-2.5">
        <Label id="staff-department" required>
          Department
        </Label>
        <ChoiceGroup
          aria-labelledby="staff-department"
          value={values.departmentId}
          onValueChange={(departmentId) => change({ departmentId, access: departmentId === staff?.departmentId ? accessOf(staff) : [] })}
          choices={departments.map((item) => ({ value: item.id, label: item.name }))}
        />
        {errors.departmentId ? (
          <p role="alert" className="text-xs font-medium text-[var(--destructive)]">
            {errors.departmentId}
          </p>
        ) : moved ? (
          <p className="text-xs text-[var(--foreground-secondary)]">Choose what they can record here. They will have to sign in again.</p>
        ) : null}
      </div>
      {values.departmentId ? (
        <CategoryAccess categories={workspace.categories.filter((item) => item.active && item.departmentId === values.departmentId)} value={values.access} onChange={(access) => change({ access })} />
      ) : null}
      {staff ? (
        <Details
          rows={[
            ["Entries", staff.historicalTransactionCount],
            ["Added", staff.createdAt ? formatDateTimeIST(staff.createdAt) : null],
            ["Last changed", staff.updatedAt ? formatDateTimeIST(staff.updatedAt) : null],
          ]}
        />
      ) : (
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-sm font-medium text-[var(--foreground)]">
          Can sign in right away
          <Switch checked={values.active} onCheckedChange={(active) => change({ active })} />
        </label>
      )}
      {staff ? (
        <div className="flex flex-wrap gap-2.5">
          <Button variant="secondary" onClick={onResetPassword}>
            <KeyRound aria-hidden="true" />
            <span>Reset password</span>
          </Button>
          <Button variant="secondary" className={staff.active ? "text-[var(--destructive)]" : undefined} onClick={onSwitch}>
            <Power aria-hidden="true" />
            <span>{staff.active ? "Turn off account" : "Turn on account"}</span>
          </Button>
        </div>
      ) : null}
    </FormDialog>
  );
}

export function ResetPasswordDialog({ staff, catalogRevision, onClose }: { staff: StaffDirectoryEntry; catalogRevision: number; onClose: () => void }) {
  const [password, setPassword] = React.useState("");
  const [again, setAgain] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  async function save() {
    const input = { newPassword: password, confirmPassword: again, confirmed: true, expectedCatalogRevision: catalogRevision };
    const check = resetPasswordContract.safeParse(input);
    if (!check.success) {
      setErrors(fieldErrors(check.error));
      return false;
    }
    const result = await staffManagementService.resetStaffPassword({ userId: staff.id, ...input });
    if (!result.ok) return result.error.message;
    toast({ variant: "success", title: "Password changed", description: `Tell ${staff.name} the new password.` });
    return null;
  }

  return (
    <FormDialog title={`New password for ${staff.name}`} description="They are signed out everywhere and need the new password to come back." submitLabel="Change password" onSubmit={save} onClose={onClose}>
      <Field id="reset-password" label="New password" required error={errors.newPassword} hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}>
        <PasswordInput
          autoComplete="new-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setErrors({});
          }}
        />
      </Field>
      <Field id="reset-confirm" label="New password again" required error={errors.confirmPassword}>
        <PasswordInput
          autoComplete="new-password"
          toggleLabel="new password again"
          value={again}
          onChange={(event) => {
            setAgain(event.target.value);
            setErrors({});
          }}
        />
      </Field>
    </FormDialog>
  );
}

export function SwitchStaffDialog({ staff, catalogRevision, onClose }: { staff: StaffDirectoryEntry; catalogRevision: number; onClose: () => void }) {
  async function save() {
    const result = await staffManagementService.setStaffActivation({ userId: staff.id, active: !staff.active, confirmed: true, expectedCatalogRevision: catalogRevision });
    if (!result.ok) return result.error.message;
    toast({ variant: "success", title: staff.active ? `${staff.name} can no longer sign in` : `${staff.name} can sign in again` });
    return null;
  }
  return (
    <FormDialog
      title={staff.active ? `Turn off ${staff.name}'s account?` : `Turn on ${staff.name}'s account?`}
      description={staff.active ? "They are signed out at once and can't sign in. Their entries stay, and you can turn the account on again." : "They can sign in again with the same password."}
      submitLabel={staff.active ? "Turn off" : "Turn on"}
      destructive={staff.active}
      onSubmit={save}
      onClose={onClose}
    />
  );
}
