import "server-only";
import type { CatalogContext } from "@shared/types/catalog";
import { buildStaffDisplayLabel } from "@shared/utils/access-rules";
import { readSnapshot } from "@backend/db/transaction";
import { assignedCategoriesOf } from "@backend/domain/directory";
import { listCategories, listDepartments, listPermissions } from "@backend/queries/category";
import { listUsers } from "@backend/queries/staff";
import type { ActionContext } from "@backend/types/context";

export function getCatalog({ db, actor }: ActionContext): Promise<CatalogContext> {
  return readSnapshot(db, async (tx) => {
    const departments = await listDepartments(tx);
    const categories = await listCategories(tx);
    if (actor.role === "admin") {
      const codes = new Map(departments.map((department) => [department.id, department.code]));
      const users = (await listUsers(tx)).map(({ id, name, role, active, departmentId }) => ({
        id, name, role, active, departmentId,
        displayLabel: role === "admin" ? "Owner / Admin" : buildStaffDisplayLabel(name, codes.get(departmentId ?? "") ?? null),
      }));
      return { department: null, departments, categories, permissions: await listPermissions(tx), users };
    }
    const permissions = await listPermissions(tx, actor.id);
    const own = new Set(assignedCategoriesOf(actor.id, categories, permissions).map((category) => category.id));
    return {
      department: departments.find((department) => department.id === actor.departmentId) ?? null,
      departments: [],
      categories: categories.filter((category) => category.active && own.has(category.id)),
      permissions,
      users: [],
    };
  });
}
