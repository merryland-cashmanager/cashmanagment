import type { MoneyAmount } from "@shared/types/money";
import type { AdminSafeTransaction } from "@shared/types/transaction";

export interface AdminNotificationDetailData {
  notification: Notification;
  linkedTransaction: AdminSafeTransaction | null;
  linkedTransactionMissing: boolean;
}

export interface AdminNotificationsOverview {
  unreadCount: number;
  totalCount: number;
  notifications: readonly Notification[];
}

export type NotificationType =
  | "expense_recorded"
  | "closing_submitted"
  | "closing_overdue"
  | "closing_discrepancy"
  | "correction_requested";

export interface Notification {
  id: string;
  recipientUserId: string;
  eventId: string;
  type: NotificationType;
  title: string;
  message: string;
  actorName: string;
  actorUserId?: string;
  departmentId?: string;
  departmentName?: string;
  categoryId?: string;
  categoryName?: string;
  amountPaise?: MoneyAmount;
  purpose?: string;
  relatedTransactionId?: string;
  transactionRef?: string;
  correctionRequestId?: string;
  businessDate?: string;
  hasReceipt?: boolean;
  balanceSnapshotAtEventPaise?: MoneyAmount;
  createdAt: string;
  readAt: string | null;
}
