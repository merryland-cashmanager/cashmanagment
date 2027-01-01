import "server-only";
import type { AdminNotificationsOverview } from "@shared/types/notification";
import { readSnapshot } from "@backend/db/transaction";
import { countNotifications, listNotifications } from "@backend/queries/notification";
import type { ActionContext } from "@backend/types/context";

const INBOX_SIZE = 200;

export function getNotifications({ db, actor }: Pick<ActionContext, "db" | "actor">): Promise<AdminNotificationsOverview> {
  return readSnapshot(db, async (tx) => {
    const { total, unread } = await countNotifications(tx, actor.id);
    return { unreadCount: unread, totalCount: total, notifications: await listNotifications(tx, actor.id, INBOX_SIZE) };
  });
}
