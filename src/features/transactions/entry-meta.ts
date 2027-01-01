import { HandCoins, Minus, Plus, SlidersHorizontal, type LucideIcon } from "lucide-react";
import type { AdminSafeTransaction, StaffSafeTransaction } from "@shared/types/transaction";

/** An entry as the owner sees it, or as staff see their own. */
export type Entry = AdminSafeTransaction | StaffSafeTransaction;

export const ENTRY_META: Record<AdminSafeTransaction["type"], { label: string; icon: LucideIcon; iconClass: string }> = {
  cash_in: { label: "Cash In", icon: Plus, iconClass: "bg-[var(--success-soft)] text-[var(--success)]" },
  expense: { label: "Expense", icon: Minus, iconClass: "bg-[var(--destructive-soft)] text-[var(--destructive)]" },
  handover: { label: "Handover", icon: HandCoins, iconClass: "bg-[var(--warning-soft)] text-[var(--warning)]" },
  adjustment: { label: "Count difference", icon: SlidersHorizontal, iconClass: "bg-[var(--surface-recessed)] text-[var(--foreground)]" },
};

/** What the entry did to the cash in the counter. An entry that undoes another is already stored with the opposite sign. */
export function cashEffect(entry: Entry): number {
  return entry.type === "cash_in" || entry.type === "adjustment" ? entry.amountPaise : -entry.amountPaise;
}

/** Who or what it was for. */
export function entrySubject(entry: Entry): string {
  if (entry.type === "cash_in") return entry.customerName ?? (entry.consolidatedReference ? `Batch ${entry.consolidatedReference}` : "");
  if (entry.type === "expense") return [entry.purpose, entry.recipient].filter(Boolean).join(" · ");
  if (entry.type === "handover") return entry.sourceReference ?? "";
  return ("adjustmentReason" in entry && entry.adjustmentReason) || entry.remarks || "";
}

export const entryTitle = (entry: Entry) => (entry.type === "cash_in" || entry.type === "expense" ? entry.categoryName : ENTRY_META[entry.type].label);

/** What has happened to the entry since it was saved, if anything. */
export function entryState(entry: Entry): { label: string; variant: "warning" | "outline" | "destructive" } | null {
  if ("actorName" in entry) {
    if (entry.pendingCorrectionRequestId) return { label: "Fix requested", variant: "warning" };
    if (entry.effectiveStatus === "superseded") return { label: entry.replacedByTransactionId ? "Replaced" : "Cancelled", variant: "outline" };
    if (entry.entryRole === "reversal") return { label: "Cancels an entry", variant: "outline" };
    if (entry.entryRole === "replacement") return { label: "Fixed entry", variant: "outline" };
    return null;
  }
  const request = entry.latestCorrectionRequest?.status;
  if (request === "pending") return { label: "Fix requested", variant: "warning" };
  if (request === "rejected") return { label: "Request refused", variant: "destructive" };
  return entry.isCorrectedReplacement || request === "corrected" ? { label: "Fixed entry", variant: "outline" } : null;
}
