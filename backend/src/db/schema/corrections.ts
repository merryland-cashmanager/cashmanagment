import { sql } from "drizzle-orm";
import { check, index, jsonb, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import type { TransactionCorrectionFields } from "../../../../shared/src/types/transaction";
import { cashTransactions } from "./cash";
import { instant, internalId, publicId, recordedNow, reference } from "./columns";
import { users } from "./people";

export const correctionRequests = pgTable(
  "correction_requests",
  {
    id: internalId(),
    publicId: publicId(),
    referenceCode: text("reference_code").notNull().unique(),
    transactionId: reference("transaction_id").notNull().references(() => cashTransactions.id, { onDelete: "restrict" }),
    requestedByUserId: reference("requested_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: ["reversal_and_replacement", "reversal_only"] }).notNull(),
    proposedChanges: jsonb("proposed_changes").$type<TransactionCorrectionFields>().notNull().default({}),
    reason: text("reason").notNull(),
    status: text("status", { enum: ["pending", "corrected", "rejected"] }).notNull().default("pending"),
    requestedAt: recordedNow("requested_at"),
    resolvedByUserId: reference("resolved_by_user_id").references(() => users.id, { onDelete: "restrict" }),
    resolvedAt: instant("resolved_at"),
    resolutionReason: text("resolution_reason"),
  },
  (table) => [
    check("correction_requests_kind_check", sql`kind IN ('reversal_and_replacement', 'reversal_only')`),
    check("correction_requests_status_check", sql`status IN ('pending', 'corrected', 'rejected')`),
    check(
      "correction_requests_resolved_check",
      sql`(status = 'pending') = (resolved_at IS NULL) AND (status = 'pending') = (resolved_by_user_id IS NULL)`,
    ),
    check("correction_requests_rejected_check", sql`status <> 'rejected' OR resolution_reason IS NOT NULL`),
    uniqueIndex("correction_requests_one_pending_uq").on(table.transactionId).where(sql`status = 'pending'`),
    index("correction_requests_transaction_idx").on(table.transactionId),
    index("correction_requests_queue_idx").on(table.status, table.requestedAt.desc()),
    index("correction_requests_requested_by_idx").on(table.requestedByUserId),
    index("correction_requests_resolved_by_idx").on(table.resolvedByUserId),
  ],
);

export const corrections = pgTable(
  "corrections",
  {
    id: internalId(),
    publicId: publicId(),
    referenceCode: text("reference_code").notNull().unique(),
    /** Unique: an entry is corrected once only. */
    originalTransactionId: reference("original_transaction_id")
      .notNull()
      .unique("corrections_original_transaction_id_key")
      .references(() => cashTransactions.id, { onDelete: "restrict" }),
    correctionRequestId: reference("correction_request_id")
      .unique()
      .references(() => correctionRequests.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: ["reversal_and_replacement", "reversal_only"] }).notNull(),
    reason: text("reason").notNull(),
    correctedByUserId: reference("corrected_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    correctedAt: recordedNow("corrected_at"),
  },
  (table) => [
    check("corrections_kind_check", sql`kind IN ('reversal_and_replacement', 'reversal_only')`),
    index("corrections_corrected_by_idx").on(table.correctedByUserId),
  ],
);
