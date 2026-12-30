import { z } from "zod";

const preset = z.enum(["today", "yesterday", "last_7_days", "this_month", "custom"], "Choose a date range.").default("last_7_days");
const word = z.string().max(100).default("all");
const range = {
  datePreset: preset,
  fromDate: z.string().max(20).optional(),
  toDate: z.string().max(20).optional(),
  actorUserId: word,
  searchQuery: z.string().trim().max(100, "Search text is too long.").default(""),
  page: z.number().int().catch(1),
  pageSize: z.number().int().catch(15),
};

// Sent as a POST body: search text can be a customer's name, which must never be in a URL.
export const historyTransactionsContract = z.object({
  ...range,
  typeFilter: z.enum(["all", "cash_in", "expense", "handover", "adjustment", "correction_related"], "Choose a type.").default("all"),
  departmentId: word,
  categoryId: word,
  correctionStatus: z.enum(["all", "effective", "corrected", "reversed", "superseded", "pending_request"], "Choose a status.").default("all"),
});

export const historyAuditContract = z.object({ ...range, eventType: z.string().max(60).default("all") });

// Read from the address, so the numbers arrive as text.
export const historyClosingsContract = z.object({
  page: z.coerce.number().int().catch(1),
  pageSize: z.coerce.number().int().catch(15),
});

export type HistoryTransactionsRequest = z.output<typeof historyTransactionsContract>;
export type HistoryAuditRequest = z.output<typeof historyAuditContract>;
export type HistoryClosingsRequest = z.output<typeof historyClosingsContract>;
