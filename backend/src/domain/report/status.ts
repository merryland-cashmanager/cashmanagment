import type { ClosingLifecycleStage, DailyClosing } from "@shared/types/closing";
import type { ReportEntry } from "../../types/report";

export function getEffectiveEntryStatus(entry: Pick<ReportEntry, "entryRole" | "supersededByCorrectionId">) {
  if (entry.entryRole === "reversal") return "reversed";
  return entry.supersededByCorrectionId ? "superseded" : "effective";
}

export function lifecycleOf(closing: DailyClosing | null | undefined): ClosingLifecycleStage {
  if (!closing || closing.status === "open") return "open";
  if (closing.status === "locked") return "locked";
  return closing.recountRequested ? "recount_required" : "submitted";
}
