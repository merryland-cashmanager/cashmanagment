"use client";

import * as React from "react";
import { Field, FormDialog } from "@/components/shared";
import { PasswordInput } from "@/components/ui";
import { fieldErrors } from "@/lib/field-errors";
import { authService } from "@/services";
import { toast, useSessionStore } from "@/stores";
import { changePasswordContract } from "@shared/contracts/auth";
import { PASSWORD_MIN_LENGTH } from "@shared/utils/access-rules";

const EMPTY = { currentPassword: "", newPassword: "", confirmPassword: "" };
const FIELDS = [
  { name: "currentPassword", label: "Current password", autoComplete: "current-password" },
  { name: "newPassword", label: "New password", autoComplete: "new-password", hint: `At least ${PASSWORD_MIN_LENGTH} characters.` },
  { name: "confirmPassword", label: "New password again", autoComplete: "new-password" },
] as const;

/** For the signed-in person's own password. Signs them out everywhere, so an old phone can't carry on. */
export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const syncSession = useSessionStore((state) => state.syncSession);
  const [values, setValues] = React.useState(EMPTY);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  async function save() {
    const check = changePasswordContract.safeParse(values);
    if (!check.success) {
      setErrors(fieldErrors(check.error));
      return false;
    }
    const result = await authService.changePassword(values);
    if (!result.ok) return result.error.message;
    // The server has ended the session; the page guard takes them to sign in.
    await syncSession();
    toast({ variant: "success", title: "Password changed", description: "Sign in with the new password." });
    return null;
  }

  return (
    <FormDialog title="Change password" description="You will be signed out everywhere and sign in again with the new one." submitLabel="Change password" onSubmit={save} onClose={onClose}>
      {FIELDS.map(({ name, label, autoComplete, ...rest }) => (
        <Field key={name} id={`own-${name}`} label={label} required error={errors[name]} {...rest}>
          <PasswordInput
            autoComplete={autoComplete}
            toggleLabel={label.toLowerCase()}
            value={values[name]}
            onChange={(event) => {
              setValues((current) => ({ ...current, [name]: event.target.value }));
              setErrors({});
            }}
          />
        </Field>
      ))}
    </FormDialog>
  );
}
