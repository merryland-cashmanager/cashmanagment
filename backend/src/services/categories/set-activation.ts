import "server-only";
import type { ActivationRequest } from "@shared/contracts/staff";
import { appError } from "@backend/core/errors";
import { writeAudit } from "@backend/queries/audit";
import { findCategory, saveCategoryActive } from "@backend/queries/category";
import { runCatalogWrite } from "@backend/services/ledger/run-catalog-write";
import type { ActionContext } from "@backend/types/context";

/** Staff keep their access to a closed category; it just can't be used until the category opens again. */
export function setCategoryActivation(ctx: ActionContext, categoryId: string, input: ActivationRequest): Promise<void> {
  return runCatalogWrite(ctx, input.expectedCatalogRevision, async (write) => {
    const category = await findCategory(write.tx, categoryId);
    if (!category) throw appError("not_found", "Category could not be found.");
    if (category.active === input.active) {
      throw appError("validation_error", `Category "${category.name}" is already ${category.active ? "active" : "inactive"}.`);
    }
    await saveCategoryActive(write.tx, categoryId, input.active, write.now);
    await writeAudit(write, [
      {
        action: input.active ? "category_activated" : "category_deactivated",
        entityType: "category",
        entityId: categoryId,
        entityLabel: category.name,
        before: { active: category.active },
        after: { active: input.active },
      },
    ]);
  });
}
