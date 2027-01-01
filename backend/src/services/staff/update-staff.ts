import "server-only";
import type { UpdateStaffRequest } from "@shared/contracts/staff";
import { appError } from "@backend/core/errors";
import { assignedCategoriesOf, describeAccess } from "@backend/domain/directory";
import { writeAudit } from "@backend/queries/audit";
import { listCategories, listDepartments, listPermissions } from "@backend/queries/category";
import { deletePermissions, insertPermissions, updateStaffDetails } from "@backend/queries/staff";
import { requireDepartment } from "@backend/services/ledger/require-department";
import { runCatalogWrite, UNCHANGED } from "@backend/services/ledger/run-catalog-write";
import type { ActionContext, AuditEntry, WriteContext } from "@backend/types/context";
import { checkAssignments, endSessionsOf, requireStaffAccount } from "./staff-account";

const readAccess = async ({ tx }: WriteContext, userId: string) =>
  describeAccess(assignedCategoriesOf(userId, await listCategories(tx), await listPermissions(tx, userId)));

export function updateStaff(ctx: ActionContext, userId: string, input: UpdateStaffRequest): Promise<void> {
  return runCatalogWrite(ctx, input.expectedCatalogRevision, async (write) => {
    const { tx, now } = write;
    const user = await requireStaffAccount(tx, userId);
    if (input.expectedUpdatedAt !== undefined && input.expectedUpdatedAt !== user.updatedAt) {
      throw appError("stale_revision", "This account changed since you opened it. Close this and open it again.");
    }
    const department = await requireDepartment(tx, input.departmentId);
    const departmentChanged = department.id !== user.departmentId;
    const accessBefore = await readAccess(write, userId);
    const oldDepartment = (await listDepartments(tx)).find((item) => item.id === user.departmentId)?.name ?? "None";
    if (departmentChanged && accessBefore !== "None" && !input.confirmDepartmentChange) {
      throw appError(
        "department_change_requires_confirmation",
        `Moving from ${oldDepartment} to ${department.name} removes this person's current categories. Confirm the change before saving.`,
      );
    }
    const assignments = await checkAssignments(tx, department.id, input.categoryAssignments);

    const nameChanged = input.name !== user.name;
    const usernameChanged = input.username !== user.username;
    const endsSessions = usernameChanged || departmentChanged;

    // Old access goes first: it is tied to the old department. Access to closed categories stays, unless they moved.
    await deletePermissions(tx, userId, { keepClosedCategories: !departmentChanged });
    if (nameChanged || endsSessions) {
      await updateStaffDetails(tx, userId, { username: input.username, name: input.name, departmentId: department.id, endsSessions, now });
    }
    await insertPermissions(tx, userId, department.id, assignments);
    const accessAfter = await readAccess(write, userId);
    const accessChanged = accessAfter !== accessBefore;
    if (!nameChanged && !endsSessions && !accessChanged) return UNCHANGED;

    const about = { entityType: "staff_account", entityId: userId, entityLabel: input.username } as const;
    const entries: AuditEntry[] = [];
    if (nameChanged || usernameChanged) {
      entries.push({
        ...about,
        action: "staff_details_updated",
        before: { name: user.name, username: user.username },
        after: { name: input.name, username: input.username },
      });
    }
    if (departmentChanged) {
      entries.push({ ...about, action: "staff_department_changed", before: { departmentName: oldDepartment }, after: { departmentName: department.name } });
    }
    if (accessChanged) {
      entries.push({ ...about, action: "staff_categories_updated", before: { assignedCategories: accessBefore }, after: { assignedCategories: accessAfter } });
    }
    await writeAudit(write, entries);
    if (endsSessions) await endSessionsOf(write, user, usernameChanged ? "Username changed" : "Department changed");
  });
}
