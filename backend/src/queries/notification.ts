import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { Notification, NotificationType } from "@shared/types/notification";
import { newPublicId } from "../core/ids";
import type { Database, Transaction } from "../db/client";
import { closingIdOf, requestIdOf, transactionIdOf, userIdOf } from "./internal-ids";
import { toIso, toIsoOrNull } from "./values";

/** The facts an alert shows, kept as they were at the time. */
export type NotificationDetails = Pick<Notification, "title" | "message" | "actorName"> &
  Partial<Pick<Notification, "actorUserId" | "departmentId" | "departmentName" | "categoryId" | "categoryName" | "amountPaise" | "purpose" | "transactionRef" | "businessDate" | "hasReceipt" | "balanceSnapshotAtEventPaise">>;

export interface NewNotification {
  /** One alert per event, however often it is reported. */
  eventKey: string;
  type: NotificationType;
  details: NotificationDetails;
  createdAt: Date;
  transactionId?: string;
  closingId?: string;
  correctionRequestId?: string;
}

/** Tells the owner, in the same transaction as the event. Null when that event was already reported. */
export async function insertNotification(tx: Transaction, alert: NewNotification): Promise<string | null> {
  const id = newPublicId();
  const link = (value: string | undefined, lookup: (id: string) => SQL) => (value ? lookup(value) : sql`null`);
  const { rowCount } = await tx.execute(sql`
    insert into notifications (public_id, recipient_user_id, event_key, notification_type, transaction_id, daily_closing_id, correction_request_id, details, created_at)
    select ${id}, u.id, ${alert.eventKey}, ${alert.type}, ${link(alert.transactionId, transactionIdOf)}, ${link(alert.closingId, closingIdOf)},
      ${link(alert.correctionRequestId, requestIdOf)}, ${JSON.stringify(alert.details)}::jsonb, ${alert.createdAt}::timestamptz
    from users u where u.role = 'admin' on conflict (recipient_user_id, event_key) do nothing`);
  return rowCount ? id : null;
}

type Row = { id: string; recipient_id: string; event_key: string; type: NotificationType; details: NotificationDetails; created_at: string; read_at: string | null; transaction_id: string | null; request_id: string | null };

async function selectNotifications(tx: Database | Transaction, where: SQL, limit: number | null = null): Promise<Notification[]> {
  const { rows } = await tx.execute<Row>(sql`
    with n as materialized (select * from notifications n where ${where} order by n.created_at desc, n.id desc limit ${limit})
    select n.public_id as id, u.public_id as recipient_id, n.event_key, n.notification_type as type, n.details, n.created_at, n.read_at,
      t.public_id as transaction_id, q.public_id as request_id
    from n join users u on u.id = n.recipient_user_id left join cash_transactions t on t.id = n.transaction_id
      left join correction_requests q on q.id = n.correction_request_id
    order by n.created_at desc, n.id desc`);
  return rows.map((row) => ({
    ...row.details,
    id: row.id, recipientUserId: row.recipient_id, eventId: row.event_key, type: row.type, createdAt: toIso(row.created_at), readAt: toIsoOrNull(row.read_at),
    relatedTransactionId: row.transaction_id ?? undefined, correctionRequestId: row.request_id ?? undefined,
  }));
}

export const listNotifications = (tx: Transaction, recipientId: string, limit: number) => selectNotifications(tx, sql`n.recipient_user_id = ${userIdOf(recipientId)}`, limit);

export async function findNotification(tx: Transaction, notificationId: string, recipientId: string): Promise<Notification | null> {
  return (await selectNotifications(tx, sql`n.public_id = ${notificationId} and n.recipient_user_id = ${userIdOf(recipientId)}`))[0] ?? null;
}

export async function findNotificationId(tx: Transaction, eventKey: string): Promise<string | null> {
  const { rows } = await tx.execute<{ id: string }>(sql`
    select n.public_id as id from notifications n join users u on u.id = n.recipient_user_id where u.role = 'admin' and n.event_key = ${eventKey}`);
  return rows[0]?.id ?? null;
}

export async function countNotifications(tx: Database | Transaction, recipientId: string): Promise<{ total: number; unread: number }> {
  const { rows } = await tx.execute<{ total: number; unread: number }>(sql`
    select count(*) as total, count(*) filter (where read_at is null) as unread from notifications where recipient_user_id = ${userIdOf(recipientId)}`);
  return rows[0];
}

/** Uses the small unread index: this runs every 30 seconds. */
export async function countUnread(tx: Database | Transaction, recipientId: string): Promise<number> {
  const { rows } = await tx.execute<{ n: number }>(sql`select count(*) as n from notifications where recipient_user_id = ${userIdOf(recipientId)} and read_at is null`);
  return rows[0].n;
}

/** Without ids, marks everything unread. An alert that was read keeps its first time. */
export async function markNotificationsRead(db: Database, recipientId: string, ids: readonly string[] | undefined, now: Date): Promise<number> {
  const only = ids ? sql`and public_id = any(${sql.param([...ids])}::uuid[])` : sql``;
  const { rowCount } = await db.execute(sql`
    update notifications set read_at = ${now} where recipient_user_id = ${userIdOf(recipientId)} and read_at is null ${only}`);
  return rowCount ?? 0;
}
