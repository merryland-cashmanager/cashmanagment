import { sql } from "drizzle-orm";
import { check, date, index, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { cashTransactions } from "./cash";
import { dailyClosings } from "./closing";
import { bytes, instant, internalId, publicId, recordedNow, reference } from "./columns";
import { correctionRequests } from "./corrections";
import { users } from "./people";

export const notifications = pgTable(
  "notifications",
  {
    id: internalId(),
    publicId: publicId(),
    recipientUserId: reference("recipient_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    /** For example closing_overdue:2026-12-29. Stops duplicates. */
    eventKey: text("event_key").notNull(),
    notificationType: text("notification_type", {
      enum: ["expense_recorded", "closing_submitted", "closing_overdue", "correction_requested"],
    }).notNull(),
    transactionId: reference("transaction_id").references(() => cashTransactions.id, { onDelete: "restrict" }),
    dailyClosingId: reference("daily_closing_id").references(() => dailyClosings.id, { onDelete: "restrict" }),
    correctionRequestId: reference("correction_request_id").references(() => correctionRequests.id, { onDelete: "restrict" }),
    /** The facts shown, as they were at the time. */
    details: jsonb("details").$type<Record<string, unknown>>().notNull(),
    createdAt: recordedNow("created_at"),
    readAt: instant("read_at"),
  },
  (table) => [
    check(
      "notifications_type_check",
      sql`notification_type IN ('expense_recorded', 'closing_submitted', 'closing_overdue', 'correction_requested')`,
    ),
    unique("notifications_recipient_user_id_event_key_key").on(table.recipientUserId, table.eventKey),
    index("notifications_inbox_idx").on(table.recipientUserId, table.createdAt.desc(), table.id.desc()),
    index("notifications_unread_idx").on(table.recipientUserId).where(sql`read_at IS NULL`),
    index("notifications_transaction_idx").on(table.transactionId),
    index("notifications_closing_idx").on(table.dailyClosingId),
    index("notifications_request_idx").on(table.correctionRequestId),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: internalId(),
    publicId: publicId(),
    occurredAt: recordedNow("occurred_at"),
    businessDate: date("business_date", { mode: "string" }).notNull(),
    /** Null means the system. */
    actorUserId: reference("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
    actorName: text("actor_name").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityPublicId: uuid("entity_public_id"),
    entityLabel: text("entity_label"),
    beforeValues: jsonb("before_values").$type<Record<string, unknown>>(),
    afterValues: jsonb("after_values").$type<Record<string, unknown>>(),
    reason: text("reason"),
    /** One save can write several rows. */
    correlationId: uuid("correlation_id"),
    ipAddress: text("ip_address"),
  },
  (table) => [
    index("audit_logs_time_idx").on(table.occurredAt.desc(), table.id.desc()),
    index("audit_logs_day_idx").on(table.businessDate.desc(), table.id.desc()),
    index("audit_logs_entity_idx").on(table.entityType, table.entityPublicId, table.occurredAt.desc()),
    index("audit_logs_actor_idx").on(table.actorUserId, table.occurredAt.desc()),
  ],
);

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    id: internalId(),
    publicId: publicId(),
    actorUserId: reference("actor_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    key: text("key").notNull(),
    action: text("action").notNull(),
    requestHash: bytes("request_hash").notNull(),
    resultPublicId: uuid("result_public_id").notNull(),
    createdAt: recordedNow("created_at"),
  },
  (table) => [
    unique("idempotency_keys_actor_user_id_key_key").on(table.actorUserId, table.key),
    check("idempotency_keys_key_check", sql`length(key) BETWEEN 8 AND 100`),
    index("idempotency_keys_created_idx").on(table.createdAt),
  ],
);
