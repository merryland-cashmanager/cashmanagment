import { callApi } from "@/services/http-client";
import type { AdminNotificationsOverview, Notification } from "@shared/types/notification";

export const notificationService = {
  getNotificationsOverview: () => callApi<AdminNotificationsOverview>("GET", "/api/notifications"),
  /** Small enough to ask every 30 seconds. */
  getRevision: () => callApi<{ unreadCount: number }>("GET", "/api/revision"),
  markRead: (ids: readonly string[]) => callApi<{ markedCount: number; notifications: readonly Notification[] }>("POST", "/api/notifications/read", { body: { ids } }),
};
