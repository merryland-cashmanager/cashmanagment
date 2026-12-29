import "server-only";
import type { EntrySource } from "@backend/types/ledger";
import type { ReportEntry } from "@backend/types/report";

/** The filter lists and checks only ask who recorded what, where; no amounts or dates are needed. */
export const toSourceEntry = (source: EntrySource): ReportEntry => ({
  id: "", referenceCode: "", businessDate: "", createdAt: "", amountPaise: 0,
  type: source.type,
  actorUserId: source.actorId,
  departmentId: source.departmentId,
  categoryId: source.categoryId,
  actorNameSnapshot: source.actorName,
  categoryNameSnapshot: source.categoryName ?? undefined,
});
