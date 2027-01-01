import "server-only";
import type { ChangePasswordRequest } from "@shared/contracts/auth";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { getNormalizedUsernameKey } from "@shared/utils/access-rules";
import { invalidInput, unauthenticated } from "@backend/core/errors";
import { newPublicId } from "@backend/core/ids";
import { hashPassword, verifyPassword } from "@backend/core/password";
import { writeTransaction } from "@backend/db/transaction";
import { writeAudit } from "@backend/queries/audit";
import { revokeUserSessions } from "@backend/queries/session";
import { clearAttempts } from "@backend/queries/sign-in-attempt";
import { updatePassword } from "@backend/queries/staff";
import { findUserForSignIn, lockUnchangedUser } from "@backend/queries/user";
import type { ActionContext } from "@backend/types/context";
import { reserveAttempt } from "./reserve-attempt";

/** Changes a person's own password and signs them out everywhere. */
export async function changePassword({ db, clock, actor, ip }: ActionContext, input: ChangePasswordRequest): Promise<void> {
  const usernameKey = getNormalizedUsernameKey(actor.username);
  const address = ip ?? "unknown";
  // Someone at an unlocked phone can't guess the current password freely: the same wait as sign-in.
  await reserveAttempt(db, usernameKey, address, clock());
  const user = await findUserForSignIn(db, usernameKey);
  const check = await verifyPassword(input.currentPassword, user?.passwordHash ?? null);
  if (!user || !check.ok) throw invalidInput("Your current password is wrong.");
  const passwordHash = await hashPassword(input.newPassword);

  await writeTransaction(db, async (tx) => {
    if (!(await lockUnchangedUser(tx, user.id, user.version))) throw unauthenticated();
    const now = clock();
    await clearAttempts(tx, usernameKey, address);
    await updatePassword(tx, user.id, passwordHash, now);
    await revokeUserSessions(tx, user.id, now);
    await writeAudit({ tx, actor, now, today: getCurrentBusinessDateIST(now), correlationId: newPublicId(), ip }, [
      { action: "own_password_changed", entityType: "staff_account", entityId: user.id, entityLabel: actor.username },
    ]);
  });
}
