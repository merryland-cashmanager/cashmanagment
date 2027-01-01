import "server-only";
import type { AdminNotificationDetailData } from "@shared/types/notification";
import { notFound } from "@backend/core/errors";
import { readSnapshot } from "@backend/db/transaction";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { findNotification } from "@backend/queries/notification";
import { findTransaction } from "@backend/queries/transaction";
import type { ActionContext } from "@backend/types/context";

export function getNotificationDetail({ db, actor }: ActionContext, notificationId: string): Promise<AdminNotificationDetailData> {
  return readSnapshot(db, async (tx) => {
    const notification = await findNotification(tx, notificationId, actor.id);
    if (!notification) throw notFound("Alert");
    const linked = notification.relatedTransactionId ? await findTransaction(tx, notification.relatedTransactionId) : null;
    return { notification, linkedTransaction: linked && toAdminTransaction(linked), linkedTransactionMissing: Boolean(notification.relatedTransactionId && !linked) };
  });
}
