"use client";

import * as React from "react";
import { AccessManagementError } from "@/lib/access-management";
import { staffManagementService } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  toast,
  useSessionStore,
} from "@/stores";
import type {
  StaffAccountInput,
  StaffAccountUpdate,
  StaffActivationInput,
  StaffManagementWorkspaceData,
  StaffPasswordResetInput,
} from "@/types";

export function useStaffManagement() {
  const session = useSessionStore((state) => state.session);
  const activeAdminId =
    session?.user.role === "admin" && session.user.active
      ? session.user.id
      : null;

  const [workspaceState, setWorkspaceState] = React.useState<{
    adminId: string;
    data: StaffManagementWorkspaceData;
  } | null>(null);
  const [errorState, setErrorState] = React.useState<{
    adminId: string;
    message: string;
  } | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);
  const [isMutating, setIsMutating] = React.useState(false);

  const reload = React.useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  React.useEffect(() => {
    if (!activeAdminId) return;
    let cancelled = false;

    staffManagementService
      .getWorkspaceData()
      .then((data) => {
        if (cancelled) return;
        setWorkspaceState({ adminId: activeAdminId, data });
        setErrorState(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorState({
          adminId: activeAdminId,
          message:
            err instanceof Error
              ? err.message
              : "Unable to load Staff management workspace.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [activeAdminId, reloadTick]);

  React.useEffect(() => {
    const handleEvent = () => reload();
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === DEMO_LEDGER_STORAGE_KEY
      ) {
        reload();
      }
    };
    window.addEventListener(DEMO_LEDGER_EVENT, handleEvent);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(DEMO_LEDGER_EVENT, handleEvent);
      window.removeEventListener("storage", handleStorage);
    };
  }, [reload]);

  const workspace =
    activeAdminId && workspaceState?.adminId === activeAdminId
      ? workspaceState.data
      : null;
  const error =
    activeAdminId && errorState?.adminId === activeAdminId
      ? errorState.message
      : null;
  const isLoading = Boolean(activeAdminId) && !workspace && !error;

  const runMutation = React.useCallback(
    async <T,>(
      action: () => Promise<T & { workspace: StaffManagementWorkspaceData }>,
      successTitle: string,
      successDescription?: string,
    ): Promise<
      { ok: true; data: T } | { ok: false; code?: string; message: string }
    > => {
      if (!activeAdminId) {
        return {
          ok: false,
          code: "unauthorized",
          message: "Active Admin session is required.",
        };
      }
      setIsMutating(true);
      try {
        const result = await action();
        setWorkspaceState({
          adminId: activeAdminId,
          data: result.workspace,
        });
        setErrorState(null);
        toast({
          variant: "success",
          title: successTitle,
          ...(successDescription ? { description: successDescription } : {}),
        });
        return { ok: true, data: result };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Staff management operation failed.";
        const code = err instanceof AccessManagementError ? err.code : undefined;
        // Confirm dialogs close on click, so this toast is their only failure notice.
        toast({ variant: "destructive", title: "Staff change not saved", description: message });
        return { ok: false, code, message };
      } finally {
        setIsMutating(false);
      }
    },
    [activeAdminId],
  );

  const createStaffAccount = React.useCallback(
    async (input: StaffAccountInput) =>
      runMutation(
        () => staffManagementService.createStaffAccount(input),
        "Staff account created",
        `Account @${input.username.trim()} is ready. Share the initial password directly outside CashTrack.`,
      ),
    [runMutation],
  );

  const updateStaffAccount = React.useCallback(
    async (input: StaffAccountUpdate) =>
      runMutation(
        () => staffManagementService.updateStaffAccount(input),
        "Staff details saved",
        "Updated Staff assignments take effect immediately; historical transactions keep original attribution.",
      ),
    [runMutation],
  );

  const resetStaffPassword = React.useCallback(
    async (input: StaffPasswordResetInput) =>
      runMutation(
        () => staffManagementService.resetStaffPassword(input),
        "Staff password reset",
        "Prior Staff sessions have been invalidated. Share the new password directly outside CashTrack.",
      ),
    [runMutation],
  );

  const setStaffActivation = React.useCallback(
    async (input: StaffActivationInput) =>
      runMutation(
        () => staffManagementService.setStaffActivation(input),
        input.active ? "Staff account reactivated" : "Staff account deactivated",
        input.active
          ? "Original user ID and historical records preserved. Staff may now sign in with valid credentials."
          : "Login and new financial transactions are now blocked while historical records remain intact.",
      ),
    [runMutation],
  );

  return {
    workspace,
    isLoading,
    error,
    isMutating,
    reload,
    createStaffAccount,
    updateStaffAccount,
    resetStaffPassword,
    setStaffActivation,
  };
}
