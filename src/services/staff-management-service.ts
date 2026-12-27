import { getAssignedCategoriesForUser } from "@/lib/permissions";
import { buildStaffDirectoryEntries } from "@/lib/access-management";
import type {
  CatalogManagementSnapshot,
  StaffManagementRepository,
} from "@/repositories/contracts";
import {
  authRepository,
  staffManagementRepository,
  type AuthRepository,
} from "@/repositories";
import { AccessManagementError } from "@/lib/access-management";
import type {
  StaffAccountInput,
  StaffAccountUpdate,
  StaffActivationInput,
  StaffManagementWorkspaceData,
  StaffPasswordResetInput,
  User,
} from "@/types";

export interface StaffManagementServiceDeps {
  authRepo: AuthRepository;
  staffRepo: StaffManagementRepository;
}

const defaultDeps: StaffManagementServiceDeps = {
  authRepo: authRepository,
  staffRepo: staffManagementRepository,
};

async function requireAdminSession(
  deps: StaffManagementServiceDeps,
): Promise<User> {
  const session = await deps.authRepo.getSession();
  if (!session) {
    throw new AccessManagementError(
      "session_invalidated",
      "Your session expired or is missing. Sign in as Admin to continue.",
    );
  }
  if (session.user.role !== "admin" || !session.user.active) {
    await deps.authRepo.denied?.("admin").catch(() => undefined);
    throw new AccessManagementError(
      "unauthorized",
      "Only the Owner / Admin may access Staff account management.",
    );
  }
  return session.user;
}

function toWorkspaceData(
  snapshot: CatalogManagementSnapshot,
): StaffManagementWorkspaceData {
  const staffEntries = buildStaffDirectoryEntries({
    departments: snapshot.departments,
    categories: snapshot.categories,
    users: snapshot.users,
    permissions: snapshot.permissions,
    transactions: snapshot.transactions,
  });
  const activeStaffCount = staffEntries.filter((entry) => entry.active).length;

  return {
    catalogRevision: snapshot.catalogRevision,
    departments: snapshot.departments,
    categories: snapshot.categories,
    staffEntries,
    totalStaffCount: staffEntries.length,
    activeStaffCount,
    inactiveStaffCount: staffEntries.length - activeStaffCount,
    provisionalAccountScaleLimitNote:
      "Multiple Staff accounts can share a department. Each account requires its own category permissions.",
  };
}

export function createStaffManagementService(
  deps: StaffManagementServiceDeps = defaultDeps,
) {
  return {
    async getWorkspaceData(): Promise<StaffManagementWorkspaceData> {
      await requireAdminSession(deps);
      const snapshot = await deps.staffRepo.getWorkspaceSnapshot();
      return toWorkspaceData(snapshot);
    },

    async createStaffAccount(input: StaffAccountInput) {
      const actorAdmin = await requireAdminSession(deps);
      const result = await deps.staffRepo.createStaffAccount({
        actorAdmin,
        input,
      });
      const snapshot = await deps.staffRepo.getWorkspaceSnapshot();
      return {
        ...result,
        workspace: toWorkspaceData(snapshot),
      };
    },

    async updateStaffAccount(input: StaffAccountUpdate) {
      const actorAdmin = await requireAdminSession(deps);
      const result = await deps.staffRepo.updateStaffAccount({
        actorAdmin,
        input,
      });
      const snapshot = await deps.staffRepo.getWorkspaceSnapshot();
      return {
        ...result,
        workspace: toWorkspaceData(snapshot),
      };
    },

    async resetStaffPassword(input: StaffPasswordResetInput) {
      const actorAdmin = await requireAdminSession(deps);
      const result = await deps.staffRepo.resetStaffPassword({
        actorAdmin,
        input,
      });
      const snapshot = await deps.staffRepo.getWorkspaceSnapshot();
      return {
        ...result,
        workspace: toWorkspaceData(snapshot),
      };
    },

    async setStaffActivation(input: StaffActivationInput) {
      const actorAdmin = await requireAdminSession(deps);
      const result = await deps.staffRepo.setStaffActivation({
        actorAdmin,
        input,
      });
      const snapshot = await deps.staffRepo.getWorkspaceSnapshot();
      return {
        ...result,
        workspace: toWorkspaceData(snapshot),
      };
    },
  };
}

export const staffManagementService = createStaffManagementService();

export { getAssignedCategoriesForUser };
