import "server-only";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { newPublicId } from "@backend/core/ids";
import { writeTransaction } from "@backend/db/transaction";
import { writeAudit } from "@backend/queries/audit";
import { endSession } from "@backend/queries/session";
import type { ActionContext } from "@backend/types/context";

export async function signOut({ db, clock, actor, ip }: ActionContext): Promise<void> {
  await writeTransaction(db, async (tx) => {
    const now = clock();
    if (!(await endSession(tx, actor.sessionId, now))) return;
    await writeAudit({ tx, actor, now, today: getCurrentBusinessDateIST(now), correlationId: newPublicId(), ip }, [
      { action: "logout", entityType: "session", entityId: actor.sessionId },
    ]);
  });
}
