import "server-only";
import type { Notification } from "@shared/types/notification";
import { markNotificationsRead } from "@backend/queries/notification";
import type { ActionContext } from "@backend/types/context";
import { getNotifications } from "./list";

export async function markRead(ctx: ActionContext, ids: readonly string[] | undefined): Promise<{ markedCount: number; notifications: readonly Notification[] }> {
  const markedCount = await markNotificationsRead(ctx.db, ctx.actor.id, ids, ctx.clock());
  return { markedCount, notifications: (await getNotifications(ctx)).notifications };
}
