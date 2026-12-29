import "server-only";
import type { UpdateCategoryRequest } from "@shared/contracts/category";
import { allowedTypesToUsage } from "@shared/utils/access-rules";
import { appError } from "@backend/core/errors";
import { writeAudit } from "@backend/queries/audit";
import { findCategory, listPermissions, saveCategory, trimCategoryPermissions } from "@backend/queries/category";
import { runCatalogWrite } from "@backend/services/ledger/run-catalog-write";
import type { ActionContext } from "@backend/types/context";

export function updateCategory(ctx: ActionContext, categoryId: string, input: UpdateCategoryRequest): Promise<void> {
  return runCatalogWrite(ctx, input.expectedCatalogRevision, async (write) => {
    const { tx, now } = write;
    const category = await findCategory(tx, categoryId);
    if (!category) throw appError("not_found", "Category could not be found.");
    if (input.departmentId && input.departmentId !== category.departmentId) {
      throw appError("category_department_locked", "A category can't move to another department. Create a new one there instead.");
    }
    const allows = { cashIn: input.usage !== "expense", expense: input.usage !== "cash_in" };
    const losingAccess = (await listPermissions(tx)).filter(
      (permission) =>
        permission.categoryId === categoryId && ((permission.canCashIn && !allows.cashIn) || (permission.canExpense && !allows.expense)),
    );
    if (losingAccess.length > 0 && !input.confirmedAccessImpact) {
      throw appError(
        "usage_change_requires_confirmation",
        `This removes access to "${category.name}" for ${losingAccess.length} staff member(s). Confirm to proceed.`,
      );
    }
    await saveCategory(
      tx,
      categoryId,
      {
        name: input.name,
        allowsCashIn: allows.cashIn,
        allowsExpense: allows.expense,
        supportsConsolidated: allows.cashIn && category.supportsConsolidatedCollection,
      },
      now,
    );
    if (losingAccess.length > 0) await trimCategoryPermissions(tx, categoryId, allows);
    await writeAudit(write, [
      {
        action: "category_updated",
        entityType: "category",
        entityId: categoryId,
        entityLabel: input.name,
        before: { name: category.name, usage: allowedTypesToUsage(category.allowedTransactionTypes) },
        after: { name: input.name, usage: input.usage },
      },
    ]);
  });
}
