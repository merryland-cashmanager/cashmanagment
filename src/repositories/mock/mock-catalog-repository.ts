import { requireCurrentActor } from "@/stores/demo-storage";
import { DEMO_DEPARTMENTS } from "@/mocks/seed";
import { getCurrentBusinessDateIST } from "@/lib/dates";
import {
  AccessManagementError,
  allowedTypesToUsage,
  buildAvatarInitials,
  buildStaffDisplayLabel,
  getNormalizedCategoryKey,
  getNormalizedUsernameKey,
  mergeUserCategoryPermissions,
  normalizeAssignmentsForDepartment,
  usageToAllowedTypes,
  validateCategoryNameValue,
  validatePasswordValue,
  validateStaffFullName,
  validateUsernameValue,
} from "@/lib/access-management";
import {
  BrowserCredentialStorageAdapter,
  createCredentialVerifier,
  type CredentialStorageAdapter,
} from "@/stores/credential-storage";
import {
  ledgerStorageAdapter,
  withLedgerMutationLock,
  type LedgerPersistenceAdapter,
  type PersistedLedgerState,
} from "@/stores/ledger-storage";
import type {
  AuditEvent,
  Category,
  CategoryActivationInput,
  CategoryCreateInput,
  CategoryPermission,
  CategoryUpdateInput,
  Department,
  StaffAccountInput,
  StaffAccountUpdate,
  StaffActivationInput,
  StaffPasswordResetInput,
  User,
} from "@/types";
import type {
  CatalogManagementSnapshot,
  CatalogRepository,
  CategoryManagementRepository,
  StaffManagementRepository,
} from "../contracts";

interface MockCatalogRepositoryOptions {
  persistence?: LedgerPersistenceAdapter;
  credentials?: CredentialStorageAdapter;
  getBusinessDate?: () => string;
}

function generateStableId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function createAdminAuditEvent(params: {
  actorAdmin: User;
  businessDate: string;
  occurredAt: string;
  eventType: AuditEvent["eventType"];
  entityType: "staff_account" | "category";
  entityId: string;
  entityReferenceCode?: string;
  action: string;
  summary: string;
  beforeValues?: Record<string, unknown>;
  afterValues?: Record<string, unknown>;
}): AuditEvent {
  return {
    id: generateStableId("aud"),
    eventType: params.eventType,
    entityType: params.entityType,
    entityId: params.entityId,
    ...(params.entityReferenceCode
      ? { entityReferenceCode: params.entityReferenceCode }
      : {}),
    businessDate: params.businessDate,
    actorUserId: params.actorAdmin.id,
    actorName: params.actorAdmin.name,
    actorRole: "admin",
    occurredAt: params.occurredAt,
    action: params.action,
    summary: params.summary,
    ...(params.beforeValues ? { beforeValues: params.beforeValues } : {}),
    ...(params.afterValues ? { afterValues: params.afterValues } : {}),
  };
}

function assertAdminActorInState(
  state: PersistedLedgerState,
  actorAdmin: User,
): User {
  if (actorAdmin.role !== "admin") {
    throw new AccessManagementError(
      "unauthorized",
      "Only the Admin may manage Staff accounts and categories.",
    );
  }
  const latestAdmin = state.catalogUsers.find((u) => u.id === actorAdmin.id);
  if (!latestAdmin || latestAdmin.role !== "admin" || !latestAdmin.active) {
    throw new AccessManagementError(
      "unauthorized",
      "Authenticated Admin account is no longer active.",
    );
  }
  return latestAdmin;
}

function assertStaffTargetMutable(target: User | undefined): User {
  if (!target) {
    throw new AccessManagementError("not_found", "Staff account could not be found.");
  }
  if (target.role === "admin" || target.id === "usr_admin_01") {
    throw new AccessManagementError(
      "admin_account_protected",
      "The primary Owner / Admin account cannot be modified or deactivated through Staff management.",
    );
  }
  return target;
}

function getPermissionSetSignature(
  permissions: readonly CategoryPermission[],
  userId: string,
  categoriesById: Map<string, Category>,
): string {
  return permissions
    .filter((p) => p.userId === userId)
    .map((p) => {
      const cat = categoriesById.get(p.categoryId);
      const name = cat ? cat.name : p.categoryId;
      const modes = [
        p.canCashIn ? "Cash In" : null,
        p.canExpense ? "Expense" : null,
      ]
        .filter(Boolean)
        .join("+");
      return `${name} (${modes || "None"})`;
    })
    .sort()
    .join(", ");
}

export class MockCatalogRepository
  implements
    CatalogRepository,
    StaffManagementRepository,
    CategoryManagementRepository
{
  private readonly persistence: LedgerPersistenceAdapter;
  private readonly credentials: CredentialStorageAdapter;
  private readonly getBusinessDate: () => string;

  constructor(options: MockCatalogRepositoryOptions = {}) {
    this.persistence = options.persistence ?? ledgerStorageAdapter;
    this.credentials =
      options.credentials ?? new BrowserCredentialStorageAdapter();
    this.getBusinessDate = options.getBusinessDate ?? getCurrentBusinessDateIST;
  }

  private loadState(): PersistedLedgerState {
    return this.persistence.loadOrSeed(this.getBusinessDate());
  }

  private checkSession(state: PersistedLedgerState, admin: User): void {
    if (this.persistence === ledgerStorageAdapter && typeof window !== "undefined") {
      requireCurrentActor(state.catalogUsers, admin.id, "admin");
    }
  }

  // Credential I/O can yield even when Web Locks are unavailable. Never publish
  // a snapshot that lost a concurrent change while the credential was prepared.
  private checkSnapshot(state: PersistedLedgerState, admin: User): void {
    this.checkSession(state, admin);
    if (JSON.stringify(this.loadState()) !== JSON.stringify(state)) {
      throw new AccessManagementError("stale_revision", "Data changed. Refresh and retry.");
    }
  }

  async getCatalogRevision(): Promise<number> {
    return this.loadState().catalogRevision;
  }

  async listDepartments(): Promise<readonly Department[]> {
    return DEMO_DEPARTMENTS.map((dept) => ({ ...dept }));
  }

  async getDepartmentById(departmentId: string): Promise<Department | null> {
    const found = DEMO_DEPARTMENTS.find((dept) => dept.id === departmentId);
    return found ? { ...found } : null;
  }

  async listCategories(): Promise<readonly Category[]> {
    return this.loadState().catalogCategories.map((cat) => ({
      ...cat,
      allowedTransactionTypes: [...cat.allowedTransactionTypes],
    }));
  }

  async listCategoryPermissions(): Promise<readonly CategoryPermission[]> {
    return this.loadState().catalogPermissions.map((perm) => ({ ...perm }));
  }

  async listUsers(): Promise<readonly User[]> {
    return this.loadState().catalogUsers.map((user) => ({ ...user }));
  }

  async getPrimaryAdminRecipientId(): Promise<string | null> {
    const admin = this.loadState().catalogUsers.find(
      (user) => user.role === "admin" && user.active,
    );
    return admin?.id ?? null;
  }

  async getWorkspaceSnapshot(): Promise<CatalogManagementSnapshot> {
    const state = this.loadState();
    return {
      catalogRevision: state.catalogRevision,
      departments: DEMO_DEPARTMENTS.map((dept) => ({ ...dept })),
      categories: state.catalogCategories.map((cat) => ({
        ...cat,
        allowedTransactionTypes: [...cat.allowedTransactionTypes],
      })),
      users: state.catalogUsers.map((user) => ({ ...user })),
      permissions: state.catalogPermissions.map((perm) => ({ ...perm })),
      transactions: state.transactions,
    };
  }

  async createStaffAccount(params: {
    actorAdmin: User;
    input: StaffAccountInput;
  }): Promise<{
    user: User;
    permissions: readonly CategoryPermission[];
    auditEvent: AuditEvent;
    catalogRevision: number;
  }> {
    const nameResult = validateStaffFullName(params.input.name);
    if (!nameResult.valid) {
      throw new AccessManagementError("validation_error", nameResult.message);
    }
    const usernameResult = validateUsernameValue(params.input.username);
    if (!usernameResult.valid) {
      throw new AccessManagementError("validation_error", usernameResult.message);
    }
    const passwordResult = validatePasswordValue(
      params.input.initialPassword,
      params.input.confirmPassword,
    );
    if (!passwordResult.valid) {
      throw new AccessManagementError("validation_error", passwordResult.message);
    }

    const department = DEMO_DEPARTMENTS.find(
      (d) => d.id === params.input.departmentId && d.active,
    );
    if (!department) {
      throw new AccessManagementError(
        "validation_error",
        "A valid active department must be selected.",
      );
    }

    const newUserId = generateStableId("usr_staff");
    const nowIso = new Date().toISOString();
    // Derive PBKDF2 verifier outside store save so credential failure never leaves partial state.
    const verifier = await createCredentialVerifier(
      newUserId,
      params.input.initialPassword,
      nowIso,
    );

    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const actingAdmin = assertAdminActorInState(state, params.actorAdmin);
      this.checkSession(state, actingAdmin);

      const usernameExists = state.catalogUsers.some(
        (existing) =>
          getNormalizedUsernameKey(existing.username) === usernameResult.key,
      );
      if (usernameExists) {
        throw new AccessManagementError(
          "duplicate_username",
          `Username "${usernameResult.normalized}" is already in use by another account (including inactive or Admin accounts).`,
        );
      }

      const categoriesById = new Map(
        state.catalogCategories.map((c) => [c.id, c]),
      );
      const validatedAssignments = normalizeAssignmentsForDepartment(
        params.input.categoryAssignments,
        department.id,
        categoriesById,
      );

      const newUser: User = {
        id: newUserId,
        username: usernameResult.normalized,
        name: nameResult.normalized,
        displayLabel: buildStaffDisplayLabel(nameResult.normalized, department.code),
        role: "staff",
        departmentId: department.id,
        active: params.input.active ?? true,
        avatarInitials: buildAvatarInitials(nameResult.normalized),
        createdAt: nowIso,
        updatedAt: nowIso,
        createdByAdminId: actingAdmin.id,
        sessionVersion: 1,
      };

      const nextPermissions = mergeUserCategoryPermissions(
        state.catalogPermissions,
        newUser.id,
        department.id,
        validatedAssignments,
        categoriesById,
        false,
      );

      const nextCatalogRevision = state.catalogRevision + 1;
      const assignedLabels = getPermissionSetSignature(
        nextPermissions,
        newUser.id,
        categoriesById,
      );

      const auditEvent = createAdminAuditEvent({
        actorAdmin: actingAdmin,
        businessDate: this.getBusinessDate(),
        occurredAt: nowIso,
        eventType: "staff_account_created",
        entityType: "staff_account",
        entityId: newUser.id,
        entityReferenceCode: newUser.username,
        action: "Created Staff Account",
        summary: `Created Staff account ${newUser.name} (@${newUser.username}) in ${department.name}.`,
        afterValues: {
          name: newUser.name,
          username: newUser.username,
          role: "staff",
          departmentId: department.id,
          departmentName: department.name,
          active: newUser.active,
          assignedCategories: assignedLabels || "None",
        },
      });

      const prior = this.credentials.captureRawBackup();
      const credState = await this.credentials.read();
      this.checkSnapshot(state, actingAdmin);
      if (prior !== null && prior !== this.credentials.captureRawBackup()) {
        throw new AccessManagementError("stale_revision", "Credentials changed. Refresh and retry.");
      }
      const credBackup = this.credentials.captureRawBackup();
      const nextCredState = {
        ...credState,
        verifiersByUserId: {
          ...credState.verifiersByUserId,
          [newUser.id]: verifier,
        },
      };

      await this.credentials.write(nextCredState);

      const nextLedger: PersistedLedgerState = {
        ...state,
        catalogRevision: nextCatalogRevision,
        catalogUsers: [...state.catalogUsers, newUser],
        catalogPermissions: nextPermissions,
        auditEvents: [auditEvent, ...state.auditEvents],
      };

      try {
        this.checkSnapshot(state, actingAdmin);
        this.persistence.saveState(nextLedger);
      } catch (error) {
        if (this.credentials.captureRawBackup() === JSON.stringify(nextCredState)) {
          this.credentials.restoreRawBackup(credBackup);
        }
        throw new AccessManagementError(
          "storage_failure",
          error instanceof Error
            ? `Account creation rolled back because catalog persistence failed: ${error.message}`
            : "Account creation rolled back because catalog persistence failed.",
        );
      }

      return {
        user: { ...newUser },
        permissions: nextPermissions
          .filter((p) => p.userId === newUser.id)
          .map((p) => ({ ...p })),
        auditEvent,
        catalogRevision: nextCatalogRevision,
      };
    });
  }

  async updateStaffAccount(params: {
    actorAdmin: User;
    input: StaffAccountUpdate;
  }): Promise<{
    user: User;
    permissions: readonly CategoryPermission[];
    auditEvents: readonly AuditEvent[];
    catalogRevision: number;
    departmentChanged: boolean;
    usernameChanged: boolean;
    categoriesChanged: boolean;
  }> {
    const nameResult = validateStaffFullName(params.input.name);
    if (!nameResult.valid) {
      throw new AccessManagementError("validation_error", nameResult.message);
    }
    const usernameResult = validateUsernameValue(params.input.username);
    if (!usernameResult.valid) {
      throw new AccessManagementError("validation_error", usernameResult.message);
    }
    const department = DEMO_DEPARTMENTS.find(
      (d) => d.id === params.input.departmentId && d.active,
    );
    if (!department) {
      throw new AccessManagementError(
        "validation_error",
        "A valid active department must be selected.",
      );
    }

    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const actingAdmin = assertAdminActorInState(state, params.actorAdmin);
      this.checkSession(state, actingAdmin);

      if (
        typeof params.input.expectedCatalogRevision === "number" &&
        params.input.expectedCatalogRevision !== state.catalogRevision
      ) {
        throw new AccessManagementError(
          "stale_revision",
          "Catalog data changed in another action. Refresh and review latest assignments before saving.",
        );
      }

      const targetIndex = state.catalogUsers.findIndex(
        (u) => u.id === params.input.userId,
      );
      const targetUser = assertStaffTargetMutable(
        targetIndex >= 0 ? state.catalogUsers[targetIndex] : undefined,
      );

      if (
        params.input.expectedUpdatedAt !== undefined &&
        (targetUser.updatedAt ?? null) !== params.input.expectedUpdatedAt
      ) {
        throw new AccessManagementError(
          "stale_revision",
          "This Staff account was modified elsewhere. Reload latest details before saving.",
        );
      }

      const usernameConflict = state.catalogUsers.some(
        (existing) =>
          existing.id !== targetUser.id &&
          getNormalizedUsernameKey(existing.username) === usernameResult.key,
      );
      if (usernameConflict) {
        throw new AccessManagementError(
          "duplicate_username",
          `Username "${usernameResult.normalized}" is already in use by another account.`,
        );
      }

      const previousDepartment = DEMO_DEPARTMENTS.find(
        (d) => d.id === targetUser.departmentId,
      );
      const departmentChanged = targetUser.departmentId !== department.id;

      const categoriesById = new Map(
        state.catalogCategories.map((c) => [c.id, c]),
      );

      if (departmentChanged) {
        const previousDeptPermCount = state.catalogPermissions.filter(
          (p) => p.userId === targetUser.id,
        ).length;
        if (previousDeptPermCount > 0 && !params.input.confirmDepartmentChange) {
          throw new AccessManagementError(
            "department_change_requires_confirmation",
            `Changing department from ${previousDepartment?.name ?? "previous"} to ${department.name} removes previous department category assignments. Confirm the change before saving.`,
          );
        }
      }

      const validatedAssignments = normalizeAssignmentsForDepartment(
        params.input.categoryAssignments,
        department.id,
        categoriesById,
      );

      const nextPermissions = mergeUserCategoryPermissions(
        state.catalogPermissions,
        targetUser.id,
        department.id,
        validatedAssignments,
        categoriesById,
        departmentChanged,
      );

      const oldPermSig = getPermissionSetSignature(
        state.catalogPermissions,
        targetUser.id,
        categoriesById,
      );
      const newPermSig = getPermissionSetSignature(
        nextPermissions,
        targetUser.id,
        categoriesById,
      );
      const categoriesChanged = oldPermSig !== newPermSig;
      const nameChanged = targetUser.name !== nameResult.normalized;
      const usernameChanged = targetUser.username !== usernameResult.normalized;

      if (!nameChanged && !usernameChanged && !departmentChanged && !categoriesChanged) {
        return {
          user: { ...targetUser },
          permissions: nextPermissions
            .filter((p) => p.userId === targetUser.id)
            .map((p) => ({ ...p })),
          auditEvents: [],
          catalogRevision: state.catalogRevision,
          departmentChanged: false,
          usernameChanged: false,
          categoriesChanged: false,
        };
      }

      const nowIso = new Date().toISOString();
      const shouldInvalidateSession = usernameChanged || departmentChanged;
      const nextSessionVersion = shouldInvalidateSession
        ? (targetUser.sessionVersion ?? 1) + 1
        : (targetUser.sessionVersion ?? 1);

      const updatedUser: User = {
        ...targetUser,
        name: nameResult.normalized,
        username: usernameResult.normalized,
        displayLabel: buildStaffDisplayLabel(nameResult.normalized, department.code),
        departmentId: department.id,
        avatarInitials: buildAvatarInitials(nameResult.normalized),
        updatedAt: nowIso,
        sessionVersion: nextSessionVersion,
      };

      const auditEventsToAdd: AuditEvent[] = [];
      const businessDate = this.getBusinessDate();

      if (nameChanged || usernameChanged) {
        const beforeValues: Record<string, unknown> = {};
        const afterValues: Record<string, unknown> = {};
        if (nameChanged) {
          beforeValues.name = targetUser.name;
          afterValues.name = updatedUser.name;
        }
        if (usernameChanged) {
          beforeValues.username = targetUser.username;
          afterValues.username = updatedUser.username;
        }
        auditEventsToAdd.push(
          createAdminAuditEvent({
            actorAdmin: actingAdmin,
            businessDate,
            occurredAt: nowIso,
            eventType: "staff_details_updated",
            entityType: "staff_account",
            entityId: updatedUser.id,
            entityReferenceCode: updatedUser.username,
            action: "Updated Staff Profile",
            summary: `Updated Staff profile details for ${updatedUser.name} (@${updatedUser.username}).`,
            beforeValues,
            afterValues,
          }),
        );
      }

      if (departmentChanged) {
        auditEventsToAdd.push(
          createAdminAuditEvent({
            actorAdmin: actingAdmin,
            businessDate,
            occurredAt: nowIso,
            eventType: "staff_department_changed",
            entityType: "staff_account",
            entityId: updatedUser.id,
            entityReferenceCode: updatedUser.username,
            action: "Changed Staff Department",
            summary: `Changed ${updatedUser.name}'s department from ${previousDepartment?.name ?? "None"} to ${department.name}.`,
            beforeValues: {
              departmentId: targetUser.departmentId,
              departmentName: previousDepartment?.name ?? "None",
            },
            afterValues: {
              departmentId: department.id,
              departmentName: department.name,
            },
          }),
        );
      }

      if (categoriesChanged) {
        auditEventsToAdd.push(
          createAdminAuditEvent({
            actorAdmin: actingAdmin,
            businessDate,
            occurredAt: nowIso,
            eventType: "staff_categories_updated",
            entityType: "staff_account",
            entityId: updatedUser.id,
            entityReferenceCode: updatedUser.username,
            action: "Updated Staff Categories",
            summary: `Updated category permissions for ${updatedUser.name} (@${updatedUser.username}).`,
            beforeValues: {
              assignedCategories: oldPermSig || "None",
            },
            afterValues: {
              assignedCategories: newPermSig || "None",
            },
          }),
        );
      }

      const nextUsers = state.catalogUsers.map((u, idx) =>
        idx === targetIndex ? updatedUser : u,
      );
      const nextRevision = state.catalogRevision + 1;

      try {
        this.persistence.saveState({
          ...state,
          catalogRevision: nextRevision,
          catalogUsers: nextUsers,
          catalogPermissions: nextPermissions,
          auditEvents: [...auditEventsToAdd, ...state.auditEvents],
        });
      } catch (error) {
        throw new AccessManagementError(
          "storage_failure",
          error instanceof Error ? error.message : "Failed to save Staff changes.",
        );
      }

      return {
        user: { ...updatedUser },
        permissions: nextPermissions
          .filter((p) => p.userId === updatedUser.id)
          .map((p) => ({ ...p })),
        auditEvents: auditEventsToAdd,
        catalogRevision: nextRevision,
        departmentChanged,
        usernameChanged,
        categoriesChanged,
      };
    });
  }

  async resetStaffPassword(params: {
    actorAdmin: User;
    input: StaffPasswordResetInput;
  }): Promise<{
    user: User;
    auditEvent: AuditEvent;
    catalogRevision: number;
  }> {
    if (!params.input.confirmed) {
      throw new AccessManagementError(
        "validation_error",
        "Explicit Admin confirmation is required before resetting a Staff password.",
      );
    }
    const passwordResult = validatePasswordValue(
      params.input.newPassword,
      params.input.confirmPassword,
    );
    if (!passwordResult.valid) {
      throw new AccessManagementError("validation_error", passwordResult.message);
    }

    const nowIso = new Date().toISOString();
    const verifier = await createCredentialVerifier(
      params.input.userId,
      params.input.newPassword,
      nowIso,
    );

    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const actingAdmin = assertAdminActorInState(state, params.actorAdmin);
      this.checkSession(state, actingAdmin);

      if (
        typeof params.input.expectedCatalogRevision === "number" &&
        params.input.expectedCatalogRevision !== state.catalogRevision
      ) {
        throw new AccessManagementError(
          "stale_revision",
          "Account catalog changed before password reset. Refresh and confirm target account.",
        );
      }

      const targetIndex = state.catalogUsers.findIndex(
        (u) => u.id === params.input.userId,
      );
      const targetUser = assertStaffTargetMutable(
        targetIndex >= 0 ? state.catalogUsers[targetIndex] : undefined,
      );

      const updatedUser: User = {
        ...targetUser,
        updatedAt: nowIso,
        sessionVersion: (targetUser.sessionVersion ?? 1) + 1,
      };

      const nextUsers = state.catalogUsers.map((u, idx) =>
        idx === targetIndex ? updatedUser : u,
      );
      const nextRevision = state.catalogRevision + 1;

      const auditEvent = createAdminAuditEvent({
        actorAdmin: actingAdmin,
        businessDate: this.getBusinessDate(),
        occurredAt: nowIso,
        eventType: "staff_password_reset",
        entityType: "staff_account",
        entityId: updatedUser.id,
        entityReferenceCode: updatedUser.username,
        action: "Reset Staff Password",
        summary: `Reset password for ${updatedUser.name} (@${updatedUser.username}) and invalidated prior sessions.`,
        beforeValues: { accountStatus: targetUser.active ? "active" : "inactive" },
        afterValues: {
          passwordReset: true,
          priorSessionsInvalidated: true,
        },
      });

      const prior = this.credentials.captureRawBackup();
      const credState = await this.credentials.read();
      this.checkSnapshot(state, actingAdmin);
      if (prior !== null && prior !== this.credentials.captureRawBackup()) {
        throw new AccessManagementError("stale_revision", "Credentials changed. Refresh and retry.");
      }
      const credBackup = this.credentials.captureRawBackup();
      const nextCredState = {
        ...credState,
        verifiersByUserId: {
          ...credState.verifiersByUserId,
          [updatedUser.id]: verifier,
        },
      };
      await this.credentials.write(nextCredState);

      try {
        this.checkSnapshot(state, actingAdmin);
        this.persistence.saveState({
          ...state,
          catalogRevision: nextRevision,
          catalogUsers: nextUsers,
          auditEvents: [auditEvent, ...state.auditEvents],
        });
      } catch (error) {
        if (this.credentials.captureRawBackup() === JSON.stringify(nextCredState)) {
          this.credentials.restoreRawBackup(credBackup);
        }
        throw new AccessManagementError(
          "storage_failure",
          error instanceof Error
            ? `Password reset rolled back because session invalidation audit could not be persisted: ${error.message}`
            : "Password reset rolled back because storage failed.",
        );
      }

      return {
        user: { ...updatedUser },
        auditEvent,
        catalogRevision: nextRevision,
      };
    });
  }

  async setStaffActivation(params: {
    actorAdmin: User;
    input: StaffActivationInput;
  }): Promise<{
    user: User;
    auditEvent: AuditEvent;
    catalogRevision: number;
  }> {
    if (!params.input.confirmed) {
      throw new AccessManagementError(
        "validation_error",
        "Explicit Admin confirmation is required before changing Staff account status.",
      );
    }

    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const actingAdmin = assertAdminActorInState(state, params.actorAdmin);
      this.checkSession(state, actingAdmin);

      if (
        typeof params.input.expectedCatalogRevision === "number" &&
        params.input.expectedCatalogRevision !== state.catalogRevision
      ) {
        throw new AccessManagementError(
          "stale_revision",
          "Account catalog changed before activation update. Refresh and retry.",
        );
      }

      const targetIndex = state.catalogUsers.findIndex(
        (u) => u.id === params.input.userId,
      );
      const targetUser = assertStaffTargetMutable(
        targetIndex >= 0 ? state.catalogUsers[targetIndex] : undefined,
      );

      if (targetUser.active === params.input.active) {
        throw new AccessManagementError(
          "validation_error",
          `${targetUser.name} is already ${targetUser.active ? "active" : "inactive"}.`,
        );
      }

      const nowIso = new Date().toISOString();
      const updatedUser: User = {
        ...targetUser,
        active: params.input.active,
        updatedAt: nowIso,
        sessionVersion: (targetUser.sessionVersion ?? 1) + 1,
      };

      const nextUsers = state.catalogUsers.map((u, idx) =>
        idx === targetIndex ? updatedUser : u,
      );
      const nextRevision = state.catalogRevision + 1;

      const auditEvent = createAdminAuditEvent({
        actorAdmin: actingAdmin,
        businessDate: this.getBusinessDate(),
        occurredAt: nowIso,
        eventType: updatedUser.active ? "staff_activated" : "staff_deactivated",
        entityType: "staff_account",
        entityId: updatedUser.id,
        entityReferenceCode: updatedUser.username,
        action: updatedUser.active
          ? "Reactivated Staff Account"
          : "Deactivated Staff Account",
        summary: updatedUser.active
          ? `Reactivated Staff account ${updatedUser.name} (@${updatedUser.username}); original user ID and historical records preserved.`
          : `Deactivated Staff account ${updatedUser.name} (@${updatedUser.username}); login and new financial mutations blocked while historical records remain intact.`,
        beforeValues: { active: targetUser.active },
        afterValues: { active: updatedUser.active },
      });

      try {
        this.persistence.saveState({
          ...state,
          catalogRevision: nextRevision,
          catalogUsers: nextUsers,
          auditEvents: [auditEvent, ...state.auditEvents],
        });
      } catch (error) {
        throw new AccessManagementError(
          "storage_failure",
          error instanceof Error ? error.message : "Failed to update Staff status.",
        );
      }

      return {
        user: { ...updatedUser },
        auditEvent,
        catalogRevision: nextRevision,
      };
    });
  }

  async createCategory(params: {
    actorAdmin: User;
    input: CategoryCreateInput;
  }): Promise<{
    category: Category;
    auditEvent: AuditEvent;
    catalogRevision: number;
  }> {
    const nameResult = validateCategoryNameValue(params.input.name);
    if (!nameResult.valid) {
      throw new AccessManagementError("validation_error", nameResult.message);
    }

    const department = DEMO_DEPARTMENTS.find(
      (d) => d.id === params.input.departmentId && d.active,
    );
    if (!department) {
      throw new AccessManagementError(
        "validation_error",
        "A valid active department must be selected.",
      );
    }

    const allowedTransactionTypes = usageToAllowedTypes(params.input.usage);
    if (allowedTransactionTypes.length === 0) {
      throw new AccessManagementError(
        "validation_error",
        "Select at least one permitted transaction usage (Cash In, Expense, or Both).",
      );
    }

    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const actingAdmin = assertAdminActorInState(state, params.actorAdmin);
      this.checkSession(state, actingAdmin);

      const duplicate = state.catalogCategories.some(
        (existing) =>
          existing.departmentId === department.id &&
          getNormalizedCategoryKey(existing.name) === nameResult.key,
      );
      if (duplicate) {
        throw new AccessManagementError(
          "duplicate_category",
          `Category "${nameResult.normalized}" already exists in ${department.name}.`,
        );
      }

      const nowIso = new Date().toISOString();
      const supportsConsolidated =
        department.code === "pharmacy" &&
        allowedTransactionTypes.includes("cash_in") &&
        (params.input.supportsConsolidatedCollection ?? true);

      const newCategory: Category = {
        id: generateStableId("cat"),
        departmentId: department.id,
        name: nameResult.normalized,
        allowedTransactionTypes,
        supportsConsolidatedCollection: supportsConsolidated,
        active: params.input.active ?? true,
        ...(params.input.isProvisional ? { isProvisional: true } : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextRevision = state.catalogRevision + 1;
      const auditEvent = createAdminAuditEvent({
        actorAdmin: actingAdmin,
        businessDate: this.getBusinessDate(),
        occurredAt: nowIso,
        eventType: "category_created",
        entityType: "category",
        entityId: newCategory.id,
        entityReferenceCode: newCategory.name,
        action: "Created Category",
        summary: `Created category "${newCategory.name}" in ${department.name} (${params.input.usage === "both" ? "Cash In & Expense" : params.input.usage === "cash_in" ? "Cash In only" : "Expense only"}). Explicit Staff assignment required.`,
        afterValues: {
          name: newCategory.name,
          departmentId: department.id,
          departmentName: department.name,
          usage: params.input.usage,
          active: newCategory.active,
        },
      });

      try {
        this.persistence.saveState({
          ...state,
          catalogRevision: nextRevision,
          catalogCategories: [...state.catalogCategories, newCategory],
          auditEvents: [auditEvent, ...state.auditEvents],
        });
      } catch (error) {
        throw new AccessManagementError(
          "storage_failure",
          error instanceof Error ? error.message : "Failed to create category.",
        );
      }

      return {
        category: {
          ...newCategory,
          allowedTransactionTypes: [...newCategory.allowedTransactionTypes],
        },
        auditEvent,
        catalogRevision: nextRevision,
      };
    });
  }

  async updateCategory(params: {
    actorAdmin: User;
    input: CategoryUpdateInput;
  }): Promise<{
    category: Category;
    auditEvent: AuditEvent;
    catalogRevision: number;
    usageRestricted: boolean;
  }> {
    const nameResult = validateCategoryNameValue(params.input.name);
    if (!nameResult.valid) {
      throw new AccessManagementError("validation_error", nameResult.message);
    }
    const nextAllowedTypes = usageToAllowedTypes(params.input.usage);

    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const actingAdmin = assertAdminActorInState(state, params.actorAdmin);
      this.checkSession(state, actingAdmin);

      if (
        typeof params.input.expectedCatalogRevision === "number" &&
        params.input.expectedCatalogRevision !== state.catalogRevision
      ) {
        throw new AccessManagementError(
          "stale_revision",
          "Category catalog changed elsewhere. Refresh before saving edits.",
        );
      }

      const targetIdx = state.catalogCategories.findIndex(
        (c) => c.id === params.input.categoryId,
      );
      if (targetIdx < 0) {
        throw new AccessManagementError("not_found", "Category could not be found.");
      }
      const targetCategory = state.catalogCategories[targetIdx];

      if (
        params.input.departmentId &&
        params.input.departmentId !== targetCategory.departmentId
      ) {
        const hasHistory = state.transactions.some(
          (tx) => tx.categoryId === targetCategory.id,
        );
        if (hasHistory) {
          throw new AccessManagementError(
            "category_department_locked",
            `Category "${targetCategory.name}" has historical ledger records and cannot change departments. Create a new category in the target department instead.`,
          );
        }
      }

      const duplicate = state.catalogCategories.some(
        (existing) =>
          existing.id !== targetCategory.id &&
          existing.departmentId === targetCategory.departmentId &&
          getNormalizedCategoryKey(existing.name) === nameResult.key,
      );
      if (duplicate) {
        throw new AccessManagementError(
          "duplicate_category",
          `Another category named "${nameResult.normalized}" already exists in this department.`,
        );
      }

      const previousUsage = allowedTypesToUsage(targetCategory.allowedTransactionTypes);
      const removedCashIn =
        targetCategory.allowedTransactionTypes.includes("cash_in") &&
        !nextAllowedTypes.includes("cash_in");
      const removedExpense =
        targetCategory.allowedTransactionTypes.includes("expense") &&
        !nextAllowedTypes.includes("expense");
      const usageRestricted = removedCashIn || removedExpense;

      const affectedPermissions = state.catalogPermissions.filter(
        (perm) =>
          perm.categoryId === targetCategory.id &&
          ((removedCashIn && perm.canCashIn) ||
            (removedExpense && perm.canExpense)),
      );

      if (affectedPermissions.length > 0 && !params.input.confirmedAccessImpact) {
        throw new AccessManagementError(
          "usage_change_requires_confirmation",
          `Restricting usage for "${targetCategory.name}" removes operational access for ${affectedPermissions.length} assigned Staff permission record(s). Confirm to proceed.`,
        );
      }

      const department = DEMO_DEPARTMENTS.find(
        (d) => d.id === targetCategory.departmentId,
      );
      const nowIso = new Date().toISOString();

      const updatedCategory: Category = {
        ...targetCategory,
        name: nameResult.normalized,
        allowedTransactionTypes: nextAllowedTypes,
        supportsConsolidatedCollection:
          department?.code === "pharmacy" && nextAllowedTypes.includes("cash_in")
            ? targetCategory.supportsConsolidatedCollection
            : false,
        updatedAt: nowIso,
      };

      // Update Staff permissions to drop revoked usage flags while keeping permitted flags.
      const nextPermissions = state.catalogPermissions.map((perm) => {
        if (perm.categoryId !== updatedCategory.id) return perm;
        return {
          ...perm,
          canCashIn:
            nextAllowedTypes.includes("cash_in") ? perm.canCashIn : false,
          canExpense:
            nextAllowedTypes.includes("expense") ? perm.canExpense : false,
        };
      });

      const nextCategories = state.catalogCategories.map((cat, idx) =>
        idx === targetIdx ? updatedCategory : cat,
      );
      const nextRevision = state.catalogRevision + 1;

      const auditEvent = createAdminAuditEvent({
        actorAdmin: actingAdmin,
        businessDate: this.getBusinessDate(),
        occurredAt: nowIso,
        eventType: "category_updated",
        entityType: "category",
        entityId: updatedCategory.id,
        entityReferenceCode: updatedCategory.name,
        action: "Updated Category",
        summary: `Updated category "${targetCategory.name}"${targetCategory.name !== updatedCategory.name ? ` to "${updatedCategory.name}"` : ""} (${department?.name ?? updatedCategory.departmentId}); historical transactions keep recorded names.`,
        beforeValues: {
          name: targetCategory.name,
          usage: previousUsage,
        },
        afterValues: {
          name: updatedCategory.name,
          usage: params.input.usage,
        },
      });

      try {
        this.persistence.saveState({
          ...state,
          catalogRevision: nextRevision,
          catalogCategories: nextCategories,
          catalogPermissions: nextPermissions,
          auditEvents: [auditEvent, ...state.auditEvents],
        });
      } catch (error) {
        throw new AccessManagementError(
          "storage_failure",
          error instanceof Error ? error.message : "Failed to save category changes.",
        );
      }

      return {
        category: {
          ...updatedCategory,
          allowedTransactionTypes: [...updatedCategory.allowedTransactionTypes],
        },
        auditEvent,
        catalogRevision: nextRevision,
        usageRestricted,
      };
    });
  }

  async setCategoryActivation(params: {
    actorAdmin: User;
    input: CategoryActivationInput;
  }): Promise<{
    category: Category;
    auditEvent: AuditEvent;
    catalogRevision: number;
  }> {
    if (!params.input.confirmed) {
      throw new AccessManagementError(
        "validation_error",
        "Explicit Admin confirmation is required before changing category status.",
      );
    }

    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const actingAdmin = assertAdminActorInState(state, params.actorAdmin);
      this.checkSession(state, actingAdmin);

      if (
        typeof params.input.expectedCatalogRevision === "number" &&
        params.input.expectedCatalogRevision !== state.catalogRevision
      ) {
        throw new AccessManagementError(
          "stale_revision",
          "Category catalog changed elsewhere. Refresh and retry.",
        );
      }

      const targetIdx = state.catalogCategories.findIndex(
        (c) => c.id === params.input.categoryId,
      );
      if (targetIdx < 0) {
        throw new AccessManagementError("not_found", "Category could not be found.");
      }
      const targetCategory = state.catalogCategories[targetIdx];
      if (targetCategory.active === params.input.active) {
        throw new AccessManagementError(
          "validation_error",
          `Category "${targetCategory.name}" is already ${targetCategory.active ? "active" : "inactive"}.`,
        );
      }

      const nowIso = new Date().toISOString();
      const updatedCategory: Category = {
        ...targetCategory,
        active: params.input.active,
        updatedAt: nowIso,
      };

      const assignedCount = state.catalogPermissions.filter(
        (p) => p.categoryId === targetCategory.id && (p.canCashIn || p.canExpense),
      ).length;

      const nextCategories = state.catalogCategories.map((cat, idx) =>
        idx === targetIdx ? updatedCategory : cat,
      );
      const nextRevision = state.catalogRevision + 1;

      const auditEvent = createAdminAuditEvent({
        actorAdmin: actingAdmin,
        businessDate: this.getBusinessDate(),
        occurredAt: nowIso,
        eventType: updatedCategory.active
          ? "category_activated"
          : "category_deactivated",
        entityType: "category",
        entityId: updatedCategory.id,
        entityReferenceCode: updatedCategory.name,
        action: updatedCategory.active
          ? "Reactivated Category"
          : "Deactivated Category",
        summary: updatedCategory.active
          ? `Reactivated category "${updatedCategory.name}"; dormant Staff assignments (${assignedCount}) restored.`
          : `Deactivated category "${updatedCategory.name}"; blocked from new transactions while preserving historical records and ${assignedCount} dormant assignment(s).`,
        beforeValues: { active: targetCategory.active },
        afterValues: { active: updatedCategory.active },
      });

      try {
        this.persistence.saveState({
          ...state,
          catalogRevision: nextRevision,
          catalogCategories: nextCategories,
          auditEvents: [auditEvent, ...state.auditEvents],
        });
      } catch (error) {
        throw new AccessManagementError(
          "storage_failure",
          error instanceof Error ? error.message : "Failed to update category status.",
        );
      }

      return {
        category: {
          ...updatedCategory,
          allowedTransactionTypes: [...updatedCategory.allowedTransactionTypes],
        },
        auditEvent,
        catalogRevision: nextRevision,
      };
    });
  }
}
