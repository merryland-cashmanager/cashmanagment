import {
  authRepository,
  catalogRepository,
  notificationRepository,
  transactionRepository,
  type AuthRepository,
  type CatalogRepository,
  type NotificationRepository,
  type TransactionRepository,
} from "@/repositories";
import { toAdminSafeTransaction } from "@/lib/ledger";
import type {
  AdminNotificationDetailData,
  AdminNotificationsOverview,
  Notification,
  ServiceResult,
  User,
} from "@/types";

export interface NotificationServiceDependencies {
  authRepo: AuthRepository;
  notificationRepo: NotificationRepository;
  catalogRepo?: CatalogRepository;
  txRepo?: TransactionRepository;
}

export function createNotificationService(deps: NotificationServiceDependencies) {
  const catalogRepo = deps.catalogRepo ?? catalogRepository;
  const txRepo = deps.txRepo ?? transactionRepository;

  async function resolveAuthorizedAdmin(): Promise<ServiceResult<User>> {
    const session = await deps.authRepo.getSession();
    if (!session) {
      return {
        ok: false,
        error: {
          code: "unauthenticated",
          message: "Sign in as Owner / Admin to access notifications.",
        },
      };
    }
    if (!session.user.active || session.user.role !== "admin") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Only the Owner / Admin can access Admin notifications.",
        },
      };
    }
    return { ok: true, data: session.user };
  }

  return {
    async listAdminNotifications(): Promise<
      ServiceResult<readonly Notification[]>
    > {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const items =
          await deps.notificationRepo.listNotificationsForRecipient(
            authResult.data.id
          );
        return { ok: true, data: items };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load notifications.",
          },
        };
      }
    },

    async getNotificationsOverview(): Promise<
      ServiceResult<AdminNotificationsOverview>
    > {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const items =
          await deps.notificationRepo.listNotificationsForRecipient(
            authResult.data.id
          );
        const unreadCount = items.filter((n) => n.readAt === null).length;

        return {
          ok: true,
          data: {
            unreadCount,
            totalCount: items.length,
            notifications: items,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load notification overview.",
          },
        };
      }
    },

    async getAdminUnreadCount(): Promise<ServiceResult<number>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const items =
          await deps.notificationRepo.listNotificationsForRecipient(
            authResult.data.id
          );
        return {
          ok: true,
          data: items.filter((n) => n.readAt === null).length,
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load unread count.",
          },
        };
      }
    },

    async getAdminNotificationById(
      notificationId: string
    ): Promise<ServiceResult<Notification>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const notification =
          await deps.notificationRepo.getNotificationById(notificationId);
        if (
          !notification ||
          notification.recipientUserId !== authResult.data.id
        ) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Notification record not found.",
            },
          };
        }
        return { ok: true, data: notification };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load notification details.",
          },
        };
      }
    },

    async getAdminNotificationDetail(
      notificationId: string,
      options?: { markAsRead?: boolean }
    ): Promise<ServiceResult<AdminNotificationDetailData>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        let notification =
          await deps.notificationRepo.getNotificationById(notificationId);
        if (
          !notification ||
          notification.recipientUserId !== authResult.data.id
        ) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Notification record not found.",
            },
          };
        }

        if (options?.markAsRead && notification.readAt === null) {
          const updated = await deps.notificationRepo.markNotificationRead(
            notification.id,
            authResult.data.id
          );
          if (updated) {
            notification = updated;
          }
        }

        let linkedTransaction = null;
        let linkedTransactionMissing = false;

        if (notification.relatedTransactionId) {
          const [rawTx, users, categories, departments] = await Promise.all([
            txRepo.getTransactionById(notification.relatedTransactionId),
            catalogRepo.listUsers(),
            catalogRepo.listCategories(),
            catalogRepo.listDepartments(),
          ]);

          if (rawTx) {
            linkedTransaction = toAdminSafeTransaction({
              transaction: rawTx,
              usersById: new Map(users.map((u) => [u.id, u])),
              categoriesById: new Map(categories.map((c) => [c.id, c])),
              departmentsById: new Map(departments.map((d) => [d.id, d])),
            });
          } else {
            linkedTransactionMissing = true;
          }
        }

        // Revalidate session before returning
        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.id !== authResult.data.id) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading notification details.",
            },
          };
        }

        return {
          ok: true,
          data: {
            notification,
            linkedTransaction,
            linkedTransactionMissing,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load notification detail.",
          },
        };
      }
    },

    async markNotificationRead(
      notificationId: string
    ): Promise<ServiceResult<Notification>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        const updated = await deps.notificationRepo.markNotificationRead(
          notificationId,
          authResult.data.id
        );
        if (!updated) {
          return {
            ok: false,
            error: {
              code: "not_found",
              message: "Notification record not found.",
            },
          };
        }
        return { ok: true, data: updated };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to update notification status.",
          },
        };
      }
    },

    async markAllNotificationsRead(
      targetNotificationIds?: readonly string[]
    ): Promise<
      ServiceResult<{
        markedCount: number;
        notifications: readonly Notification[];
      }>
    > {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;

        // Snapshot authorized unread IDs cleanly before mutating if caller did not supply snapshot IDs
        let snapshotIds = targetNotificationIds;
        if (!snapshotIds) {
          const current =
            await deps.notificationRepo.listNotificationsForRecipient(
              authResult.data.id
            );
          snapshotIds = current
            .filter((n) => n.readAt === null)
            .map((n) => n.id);
        }

        const result = await deps.notificationRepo.markAllNotificationsRead(
          authResult.data.id,
          snapshotIds
        );

        return { ok: true, data: result };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to mark notifications as read.",
          },
        };
      }
    },
  };
}

export const notificationService = createNotificationService({
  authRepo: authRepository,
  notificationRepo: notificationRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
});
