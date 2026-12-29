import { sql } from "drizzle-orm";
import { check, date, index, integer, pgTable, text, unique } from "drizzle-orm/pg-core";
import { instant, internalId, paise, publicId, recordedNow, reference } from "./columns";
import { users } from "./people";

/** One row per day with activity. Quiet days have no row and need no closing. */
export const dailyClosings = pgTable(
  "daily_closings",
  {
    id: internalId(),
    publicId: publicId(),
    businessDate: date("business_date", { mode: "string" }).notNull().unique(),
    status: text("status", { enum: ["open", "submitted", "locked"] }).notNull().default("open"),
    version: integer("version").notNull().default(1),
    // Everything below is written once, when the day is locked.
    openingPaise: paise("opening_paise"),
    expectedPaise: paise("expected_paise"),
    verifiedCountPaise: paise("verified_count_paise"),
    adjustmentPaise: paise("adjustment_paise"),
    adjustmentReason: text("adjustment_reason"),
    countOverrideReason: text("count_override_reason"),
    verifiedByUserId: reference("verified_by_user_id").references(() => users.id, { onDelete: "restrict" }),
    verifiedByName: text("verified_by_name"),
    verifiedAt: instant("verified_at"),
    createdAt: recordedNow("created_at"),
  },
  (table) => [
    check("daily_closings_status_check", sql`status IN ('open', 'submitted', 'locked')`),
    check("daily_closings_amounts_check", sql`opening_paise >= 0 AND expected_paise >= 0 AND verified_count_paise >= 0`),
    check(
      "daily_closings_locked_shape",
      sql`(status = 'locked') = (num_nonnulls(opening_paise, expected_paise, verified_count_paise, adjustment_paise, verified_by_user_id, verified_by_name, verified_at) = 7)
    AND (status = 'locked' OR num_nonnulls(opening_paise, expected_paise, verified_count_paise, adjustment_paise, verified_by_user_id, verified_at) = 0)`,
    ),
    check(
      "daily_closings_adjustment_adds_up",
      sql`status <> 'locked' OR (verified_count_paise = expected_paise + adjustment_paise AND (adjustment_paise = 0 OR adjustment_reason IS NOT NULL))`,
    ),
    index("daily_closings_not_locked_idx").on(table.businessDate).where(sql`status <> 'locked'`),
    index("daily_closings_verified_by_idx").on(table.verifiedByUserId),
  ],
);

/** Each physical count. A recount adds a row, never edits one. */
export const closingSubmissions = pgTable(
  "closing_submissions",
  {
    id: internalId(),
    publicId: publicId(),
    dailyClosingId: reference("daily_closing_id").notNull().references(() => dailyClosings.id, { onDelete: "restrict" }),
    revisionNumber: integer("revision_number").notNull(),
    submittedByUserId: reference("submitted_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    submittedByName: text("submitted_by_name").notNull(),
    submittedByRole: text("submitted_by_role", { enum: ["admin", "staff"] }).notNull(),
    submittedAt: recordedNow("submitted_at"),
    openingPaise: paise("opening_paise").notNull(),
    cashInPaise: paise("cash_in_paise").notNull(),
    expensePaise: paise("expense_paise").notNull(),
    handoverPaise: paise("handover_paise").notNull(),
    expectedPaise: paise("expected_paise").notNull(),
    countedPaise: paise("counted_paise").notNull(),
    remarks: text("remarks"),
    recountRequestedByUserId: reference("recount_requested_by_user_id").references(() => users.id, { onDelete: "restrict" }),
    recountRequestedAt: instant("recount_requested_at"),
    recountReason: text("recount_reason"),
  },
  (table) => [
    unique("closing_submissions_daily_closing_id_revision_number_key").on(table.dailyClosingId, table.revisionNumber),
    check("closing_submissions_revision_check", sql`revision_number > 0`),
    check("closing_submissions_counted_check", sql`counted_paise >= 0`),
    check("closing_submissions_remarks_check", sql`length(remarks) <= 300`),
    check("closing_submissions_expected_check", sql`expected_paise = opening_paise + cash_in_paise - expense_paise - handover_paise`),
    check("closing_submissions_difference_check", sql`counted_paise = expected_paise OR remarks IS NOT NULL`),
    check("closing_submissions_recount_check", sql`num_nonnulls(recount_requested_by_user_id, recount_requested_at, recount_reason) IN (0, 3)`),
    index("closing_submissions_submitted_by_idx").on(table.submittedByUserId),
    index("closing_submissions_recount_by_idx").on(table.recountRequestedByUserId),
  ],
);
