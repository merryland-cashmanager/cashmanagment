import "server-only";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { newPublicId } from "@backend/core/ids";
import { writeTransaction } from "@backend/db/transaction";
import { writeAudit } from "@backend/queries/audit";
import { hasSessionAudit } from "@backend/queries/session";
import type { ActionContext } from "@backend/types/context";

/** Notes that a staff member opened an owner page. Once per session, so it can't be used to flood the history. */
export async function recordAccessDenied({ db, clock, actor, ip }: ActionContext): Promise<void> {
  if (actor.role === "admin") return;
  await writeTransaction(db, async (tx) => {
    if (await hasSessionAudit(tx, actor.sessionId, "access_denied")) return;
    const now = clock();
    await writeAudit({ tx, actor, now, today: getCurrentBusinessDateIST(now), correlationId: newPublicId(), ip }, [
      { action: "access_denied", entityType: "session", entityId: actor.sessionId, entityLabel: "Admin workspace" },
    ]);
  });
}
