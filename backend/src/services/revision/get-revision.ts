import "server-only";
import { readSnapshot } from "@backend/db/transaction";
import { readCounter } from "@backend/queries/counter";
import { countUnread } from "@backend/queries/notification";
import type { ActionContext } from "@backend/types/context";

/** What an open page polls to learn that something changed. */
export const getRevision = ({ db, actor }: Pick<ActionContext, "db" | "actor">) =>
  readSnapshot(db, async (tx) => {
    const { ledgerRevision, catalogRevision } = await readCounter(tx);
    return { ledgerRevision, catalogRevision, unreadCount: actor.role === "admin" ? await countUnread(tx, actor.id) : 0 };
  });
