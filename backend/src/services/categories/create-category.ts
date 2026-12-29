import "server-only";
import type { CreateCategoryRequest } from "@shared/contracts/category";
import { writeAudit } from "@backend/queries/audit";
import { insertCategory } from "@backend/queries/category";
import { runCatalogWrite } from "@backend/services/ledger/run-catalog-write";
import { requireDepartment } from "@backend/services/ledger/require-department";
import type { ActionContext } from "@backend/types/context";

export function createCategory(ctx: ActionContext, input: CreateCategoryRequest): Promise<void> {
  return runCatalogWrite(ctx, undefined, async (write) => {
    const department = await requireDepartment(write.tx, input.departmentId);
    const allowsCashIn = input.usage !== "expense";
    const active = input.active ?? true;
    const id = await insertCategory(write.tx, {
      departmentId: department.id,
      name: input.name,
      allowsCashIn,
      allowsExpense: input.usage !== "cash_in",
      supportsConsolidated: department.code === "pharmacy" && allowsCashIn && (input.supportsConsolidatedCollection ?? true),
      isProvisional: input.isProvisional ?? false,
      isActive: active,
      now: write.now,
    });
    await writeAudit(write, [
      {
        action: "category_created",
        entityType: "category",
        entityId: id,
        entityLabel: input.name,
        after: { name: input.name, departmentName: department.name, usage: input.usage, active },
      },
    ]);
  });
}
