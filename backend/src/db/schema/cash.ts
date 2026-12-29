import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, foreignKey, index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { dailyClosings } from "./closing";
import { bytes, instant, internalId, paise, publicId, recordedNow, reference } from "./columns";
import { categories, departments, users } from "./people";

/** One row. Every write locks it first, so two saves can never use the same cash. */
export const cashCounter = pgTable(
  "cash_counter",
  {
    id: bigint("id", { mode: "number" }).primaryKey().default(1),
    publicId: publicId(),
    openingBusinessDate: date("opening_business_date", { mode: "string" }).notNull(),
    openingBalancePaise: paise("opening_balance_paise").notNull(),
    /** +1 per ledger write; what open screens poll. */
    ledgerRevision: bigint("ledger_revision", { mode: "number" }).notNull().default(0),
    /** +1 per staff or category write. */
    catalogRevision: bigint("catalog_revision", { mode: "number" }).notNull().default(1),
  },
  () => [
    check("cash_counter_single_row", sql`id = 1`),
    check("cash_counter_opening_check", sql`opening_balance_paise >= 0`),
  ],
);

export const documentSequences = pgTable(
  "document_sequences",
  {
    id: internalId(),
    publicId: publicId(),
    prefix: text("prefix").notNull().unique(),
    nextNumber: bigint("next_number", { mode: "number" }).notNull().default(1),
  },
  () => [check("document_sequences_next_check", sql`next_number > 0`)],
);

export const receipts = pgTable(
  "receipts",
  {
    id: internalId(),
    publicId: publicId(),
    uploadedByUserId: reference("uploaded_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    /** Random; never the user's file name. */
    objectKey: text("object_key").notNull().unique(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type", { enum: ["image/jpeg", "image/png", "image/webp"] }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: bytes("sha256").notNull(),
    createdAt: recordedNow("created_at"),
  },
  (table) => [
    check("receipts_mime_type_check", sql`mime_type IN ('image/jpeg', 'image/png', 'image/webp')`),
    check("receipts_size_check", sql`size_bytes BETWEEN 1 AND 4194304`),
    index("receipts_uploaded_by_idx").on(table.uploadedByUserId),
    index("receipts_created_idx").on(table.createdAt),
  ],
);

export const cashTransactions = pgTable(
  "cash_transactions",
  {
    id: internalId(),
    publicId: publicId(),
    referenceCode: text("reference_code").notNull().unique(),
    businessDate: date("business_date", { mode: "string" }).notNull(),
    recordedAt: recordedNow("recorded_at"),
    transactionType: text("transaction_type", { enum: ["cash_in", "expense", "handover", "adjustment"] }).notNull(),
    entryRole: text("entry_role", { enum: ["standard", "reversal", "replacement"] }).notNull().default("standard"),
    amountPaise: paise("amount_paise").notNull(),
    /** The only column that may ever change. */
    isSuperseded: boolean("is_superseded").notNull().default(false),
    /** The original entry, on a reversal or a replacement. */
    correctsTransactionId: reference("corrects_transaction_id"),
    // Who and what, with names as they were at the time.
    actorUserId: reference("actor_user_id").notNull(),
    recordedByUserId: reference("recorded_by_user_id").notNull(),
    actorName: text("actor_name").notNull(),
    departmentId: reference("department_id").references(() => departments.id, { onDelete: "restrict" }),
    departmentName: text("department_name"),
    categoryId: reference("category_id"),
    categoryName: text("category_name"),
    // Cash in
    collectionMode: text("collection_mode", { enum: ["individual", "consolidated"] }),
    customerName: text("customer_name"),
    consolidatedReference: text("consolidated_reference"),
    salesCount: integer("sales_count"),
    // Expense
    purpose: text("purpose"),
    recipient: text("recipient"),
    receiptId: reference("receipt_id"),
    // Handover
    handoverSourceType: text("handover_source_type", { enum: ["staff", "shared_counter"] }),
    handoverSourceUserId: reference("handover_source_user_id"),
    handoverSourceName: text("handover_source_name"),
    receivedByUserId: reference("received_by_user_id"),
    physicalReceiptConfirmedAt: instant("physical_receipt_confirmed_at"),
    remarks: text("remarks"),
    backdateReason: text("backdate_reason"),
  },
  (table) => [
    foreignKey({ name: "cash_transactions_day_fk", columns: [table.businessDate], foreignColumns: [dailyClosings.businessDate] }).onDelete("restrict"),
    foreignKey({ name: "cash_transactions_corrects_fk", columns: [table.correctsTransactionId], foreignColumns: [table.id] }).onDelete("restrict"),
    foreignKey({ name: "cash_transactions_actor_fk", columns: [table.actorUserId], foreignColumns: [users.id] }).onDelete("restrict"),
    foreignKey({ name: "cash_transactions_recorded_by_fk", columns: [table.recordedByUserId], foreignColumns: [users.id] }).onDelete("restrict"),
    foreignKey({ name: "cash_transactions_source_user_fk", columns: [table.handoverSourceUserId], foreignColumns: [users.id] }).onDelete("restrict"),
    foreignKey({ name: "cash_transactions_received_by_fk", columns: [table.receivedByUserId], foreignColumns: [users.id] }).onDelete("restrict"),
    foreignKey({ name: "cash_transactions_receipt_fk", columns: [table.receiptId], foreignColumns: [receipts.id] }).onDelete("restrict"),
    foreignKey({
      name: "cash_transactions_category_fk",
      columns: [table.categoryId, table.departmentId],
      foreignColumns: [categories.id, categories.departmentId],
    }).onDelete("restrict"),
    check("cash_transactions_type_check", sql`transaction_type IN ('cash_in', 'expense', 'handover', 'adjustment')`),
    check("cash_transactions_role_check", sql`entry_role IN ('standard', 'reversal', 'replacement')`),
    check("cash_transactions_mode_check", sql`collection_mode IN ('individual', 'consolidated')`),
    check("cash_transactions_source_check", sql`handover_source_type IN ('staff', 'shared_counter')`),
    check(
      "cash_transactions_lengths",
      sql`length(customer_name) BETWEEN 1 AND 120 AND length(consolidated_reference) BETWEEN 1 AND 64 AND sales_count BETWEEN 1 AND 100000
    AND length(purpose) BETWEEN 1 AND 160 AND length(recipient) <= 120 AND length(remarks) <= 300`,
    ),
    check(
      "cash_transactions_amount",
      sql`CASE
    WHEN transaction_type = 'adjustment' THEN entry_role = 'standard' AND amount_paise <> 0
    WHEN entry_role = 'reversal' THEN amount_paise BETWEEN -99999999999 AND -1
    ELSE amount_paise BETWEEN 1 AND 99999999999 END`,
    ),
    check("cash_transactions_correction_link", sql`(entry_role = 'standard') = (corrects_transaction_id IS NULL)`),
    check("cash_transactions_reversal_final", sql`NOT (entry_role = 'reversal' AND is_superseded)`),
    check(
      "cash_transactions_shape",
      sql`CASE transaction_type
    WHEN 'cash_in' THEN num_nonnulls(category_id, department_id, category_name, department_name, collection_mode) = 5
      AND num_nonnulls(purpose, recipient, receipt_id, handover_source_type, received_by_user_id) = 0
      AND CASE collection_mode
        WHEN 'individual' THEN customer_name IS NOT NULL AND consolidated_reference IS NULL AND sales_count IS NULL
        ELSE customer_name IS NULL AND consolidated_reference IS NOT NULL END
    WHEN 'expense' THEN num_nonnulls(category_id, department_id, category_name, department_name, purpose) = 5
      AND num_nonnulls(collection_mode, customer_name, consolidated_reference, sales_count, handover_source_type, received_by_user_id) = 0
    WHEN 'handover' THEN num_nonnulls(handover_source_type, handover_source_name, received_by_user_id, physical_receipt_confirmed_at) = 4
      AND (handover_source_type = 'staff') = (handover_source_user_id IS NOT NULL)
      AND num_nonnulls(category_id, department_id, collection_mode, customer_name, consolidated_reference, sales_count, purpose, recipient, receipt_id) = 0
    ELSE num_nonnulls(category_id, department_id, collection_mode, customer_name, consolidated_reference, sales_count, purpose, recipient,
                      receipt_id, handover_source_type, received_by_user_id) = 0 END`,
    ),
    index("cash_transactions_day_list_idx").on(table.businessDate.desc(), table.recordedAt.desc(), table.id.desc()),
    index("cash_transactions_actor_idx").on(table.actorUserId, table.businessDate.desc()),
    index("cash_transactions_category_idx").on(table.categoryId, table.departmentId, table.businessDate.desc()),
    index("cash_transactions_department_idx").on(table.departmentId, table.businessDate.desc()),
    index("cash_transactions_recorded_by_idx").on(table.recordedByUserId),
    index("cash_transactions_receipt_idx").on(table.receiptId).where(sql`receipt_id IS NOT NULL`),
    index("cash_transactions_source_user_idx").on(table.handoverSourceUserId).where(sql`handover_source_user_id IS NOT NULL`),
    index("cash_transactions_received_by_idx").on(table.receivedByUserId).where(sql`received_by_user_id IS NOT NULL`),
    // One receipt belongs to one expense. Its corrections may carry it on.
    uniqueIndex("cash_transactions_receipt_once_uq").on(table.receiptId).where(sql`receipt_id IS NOT NULL AND entry_role = 'standard'`),
    // A pharmacy batch reference counts once per day and department. Corrected entries release it.
    uniqueIndex("cash_transactions_batch_ref_uq")
      .on(table.businessDate, table.departmentId, sql`upper(btrim(consolidated_reference))`)
      .where(sql`consolidated_reference IS NOT NULL AND entry_role <> 'reversal' AND NOT is_superseded`),
    // At most one closing adjustment per day; this is how a closing finds its adjustment.
    uniqueIndex("cash_transactions_one_adjustment_uq").on(table.businessDate).where(sql`transaction_type = 'adjustment'`),
    // An entry is reversed once and replaced at most once.
    uniqueIndex("cash_transactions_correction_uq")
      .on(table.correctsTransactionId, table.entryRole)
      .where(sql`corrects_transaction_id IS NOT NULL`),
  ],
);
