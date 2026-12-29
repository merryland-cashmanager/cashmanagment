import { callApi } from "@/services/http-client";
import type { AdminNotificationDetailData, AdminNotificationsOverview, Notification } from "@shared/types/notification";
import type { ServiceResult } from "@shared/types/service-result";

const markRead = (ids?: readonly string[]) =>
  callApi<{ markedCount: number; notifications: readonly Notification[] }>("POST", "/api/notifications/read", { body: { ids } });

export const notificationService = {
  getNotificationsOverview: () => callApi<AdminNotificationsOverview>("GET", "/api/notifications"),

  async getAdminUnreadCount(): Promise<ServiceResult<number>> {
    const result = await callApi<{ unreadCount: number }>("GET", "/api/revision");
    return result.ok ? { ok: true, data: result.data.unreadCount } : result;
  },

  async getAdminNotificationDetail(notificationId: string, options?: { markAsRead?: boolean }): Promise<ServiceResult<AdminNotificationDetailData>> {
    const result = await callApi<AdminNotificationDetailData>("GET", `/api/notifications/${notificationId}`);
    if (!result.ok || !options?.markAsRead || result.data.notification.readAt !== null) return result;
    const marked = await markRead([notificationId]);
    const notification = marked.ok ? marked.data.notifications.find((item) => item.id === notificationId) : undefined;
    return notification ? { ok: true, data: { ...result.data, notification } } : result;
  },

  markAllNotificationsRead: markRead,
};
