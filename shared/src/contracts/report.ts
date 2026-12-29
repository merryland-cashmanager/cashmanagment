import { z } from "zod";
import { REPORT_PRESETS, VALID_SECTION_ID_SET } from "@shared/utils/report-options";
import type { ReportSectionId, ReportType } from "@shared/types/report";

const UNKNOWN = "Unknown report option. Reset the report filters and try again.";

export const reportContract = z.object({
  reportType: z.enum(REPORT_PRESETS.map((preset) => preset.id) as [ReportType, ...ReportType[]], UNKNOWN),
  dateRange: z.object({
    preset: z.enum(["today", "yesterday", "last_7_days", "this_month", "custom"], UNKNOWN),
    fromDate: z.string().max(20).optional(),
    toDate: z.string().max(20).optional(),
  }),
  filters: z.object({
    departmentId: z.string().max(100),
    categoryId: z.string().max(100),
    actorUserId: z.string().max(100),
    transactionType: z.enum(["all", "cash_in", "expense", "handover", "adjustment"], UNKNOWN),
  }),
  detailLevel: z.enum(["summary_only", "detailed_only", "summary_and_details"], UNKNOWN),
  selectedSections: z
    .array(z.enum([...VALID_SECTION_ID_SET] as [ReportSectionId, ...ReportSectionId[]], "Report configuration contains an unrecognized section."))
    .max(40, UNKNOWN),
});
