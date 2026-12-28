"use client";

import * as React from "react";
import { AccessManagementError } from "@/lib/access-management";
import { categoryManagementService } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  toast,
  useSessionStore,
} from "@/stores";
import type {
  CategoryActivationInput,
  CategoryCreateInput,
  CategoryManagementWorkspaceData,
  CategoryUpdateInput,
} from "@/types";

export function useCategoryManagement() {
  const session = useSessionStore((state) => state.session);
  const activeAdminId =
    session?.user.role === "admin" && session.user.active
      ? session.user.id
      : null;

  const [workspaceState, setWorkspaceState] = React.useState<{
    adminId: string;
    data: CategoryManagementWorkspaceData;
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

    categoryManagementService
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
              : "Unable to load Category management workspace.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [activeAdminId, reloadTick]);

  React.useEffect(() => {
    const handleEvent = () => reload();
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === DEMO_LEDGER_STORAGE_KEY) {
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
      action: () => Promise<T & { workspace: CategoryManagementWorkspaceData }>,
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
            : "Category management operation failed.";
        const code = err instanceof AccessManagementError ? err.code : undefined;
        // Confirm dialogs close on click, so this toast is their only failure notice.
        toast({ variant: "destructive", title: "Category not saved", description: message });
        return { ok: false, code, message };
      } finally {
        setIsMutating(false);
      }
    },
    [activeAdminId],
  );

  const createCategory = React.useCallback(
    async (input: CategoryCreateInput) =>
      runMutation(
        () => categoryManagementService.createCategory(input),
        "Category created",
        "Assign this category explicitly on Staff Management before Staff can record under it.",
      ),
    [runMutation],
  );

  const updateCategory = React.useCallback(
    async (input: CategoryUpdateInput) =>
      runMutation(
        () => categoryManagementService.updateCategory(input),
        "Category updated",
        "Category updates apply to future entries; historical transactions keep their recorded labels.",
      ),
    [runMutation],
  );

  const setCategoryActivation = React.useCallback(
    async (input: CategoryActivationInput) =>
      runMutation(
        () => categoryManagementService.setCategoryActivation(input),
        input.active ? "Category reactivated" : "Category deactivated",
        input.active
          ? "Category is active again and dormant Staff assignments are usable."
          : "Hidden from new forms while preserving historical records and dormant Staff assignments.",
      ),
    [runMutation],
  );

  return {
    workspace,
    isLoading,
    error,
    isMutating,
    reload,
    createCategory,
    updateCategory,
    setCategoryActivation,
  };
}
