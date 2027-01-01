import "server-only";
import type { ResetPasswordRequest } from "@shared/contracts/staff";
import { hashPassword } from "@backend/core/password";
import { writeAudit } from "@backend/queries/audit";
import { updatePassword } from "@backend/queries/staff";
import { runCatalogWrite } from "@backend/services/ledger/run-catalog-write";
import type { ActionContext } from "@backend/types/context";
import { endSessionsOf, requireStaffAccount } from "./staff-account";

export async function resetPassword(ctx: ActionContext, userId: string, input: ResetPasswordRequest): Promise<void> {
  const passwordHash = await hashPassword(input.newPassword);
  await runCatalogWrite(ctx, input.expectedCatalogRevision, async (write) => {
    const user = await requireStaffAccount(write.tx, userId);
    await updatePassword(write.tx, userId, passwordHash, write.now);
    await writeAudit(write, [{ action: "staff_password_reset", entityType: "staff_account", entityId: userId, entityLabel: user.username }]);
    await endSessionsOf(write, user, "Credentials reset");
  });
}
