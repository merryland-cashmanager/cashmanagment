import "server-only";
import type { ActivationRequest } from "@shared/contracts/staff";
import { appError } from "@backend/core/errors";
import { writeAudit } from "@backend/queries/audit";
import { updateActive } from "@backend/queries/staff";
import { runCatalogWrite } from "@backend/services/ledger/run-catalog-write";
import type { ActionContext } from "@backend/types/context";
import { endSessionsOf, requireStaffAccount } from "./staff-account";

export function setStaffActivation(ctx: ActionContext, userId: string, input: ActivationRequest): Promise<void> {
  return runCatalogWrite(ctx, input.expectedCatalogRevision, async (write) => {
    const user = await requireStaffAccount(write.tx, userId);
    if (user.active === input.active) throw appError("validation_error", `${user.name} is already ${user.active ? "active" : "inactive"}.`);
    await updateActive(write.tx, userId, input.active, write.now);
    await writeAudit(write, [
      {
        action: input.active ? "staff_activated" : "staff_deactivated",
        entityType: "staff_account",
        entityId: userId,
        entityLabel: user.username,
        before: { active: user.active },
        after: { active: input.active },
      },
    ]);
    if (!input.active) await endSessionsOf(write, user, "Account closed");
  });
}
