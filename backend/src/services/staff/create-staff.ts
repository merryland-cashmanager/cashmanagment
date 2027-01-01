import "server-only";
import type { CreateStaffRequest } from "@shared/contracts/staff";
import { hashPassword } from "@backend/core/password";
import { assignedCategoriesOf, describeAccess } from "@backend/domain/directory";
import { writeAudit } from "@backend/queries/audit";
import { listCategories, listPermissions } from "@backend/queries/category";
import { insertPermissions, insertStaff } from "@backend/queries/staff";
import { requireDepartment } from "@backend/services/ledger/require-department";
import { runCatalogWrite } from "@backend/services/ledger/run-catalog-write";
import type { ActionContext } from "@backend/types/context";
import { checkAssignments } from "./staff-account";

export async function createStaff(ctx: ActionContext, input: CreateStaffRequest): Promise<void> {
  // Slow on purpose, so it runs before anyone has to wait for the lock.
  const passwordHash = await hashPassword(input.initialPassword);
  await runCatalogWrite(ctx, undefined, async (write) => {
    const { tx, now, actor } = write;
    const department = await requireDepartment(tx, input.departmentId);
    const assignments = await checkAssignments(tx, department.id, input.categoryAssignments);
    const active = input.active ?? true;
    const id = await insertStaff(tx, { username: input.username, name: input.name, departmentId: department.id, passwordHash, active, createdById: actor.id, now });
    await insertPermissions(tx, id, department.id, assignments);
    const access = assignedCategoriesOf(id, await listCategories(tx), await listPermissions(tx, id));
    await writeAudit(write, [
      {
        action: "staff_account_created",
        entityType: "staff_account",
        entityId: id,
        entityLabel: input.username,
        after: { name: input.name, username: input.username, departmentName: department.name, active, assignedCategories: describeAccess(access) },
      },
    ]);
  });
}
