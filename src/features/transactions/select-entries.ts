import { cashEffect, entrySubject, type Entry } from "./entry-meta";

export interface EntryFilter {
  type: "all" | Entry["type"];
  /** A user id, or "all". */
  person: string;
  departmentId: string;
  categoryId: string;
  query: string;
}

export const NO_FILTER: EntryFilter = { type: "all", person: "all", departmentId: "all", categoryId: "all", query: "" };

const isBy = (entry: Entry, person: string) => "actorName" in entry && (entry.actorUserId === person || entry.handoverSourceUserId === person);

export function selectEntries<T extends Entry>(entries: readonly T[], { type, person, departmentId, categoryId, query }: EntryFilter): T[] {
  const wanted = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (type !== "all" && entry.type !== type) return false;
    if (person !== "all" && !isBy(entry, person)) return false;
    if (departmentId !== "all" && entry.departmentId !== departmentId) return false;
    if (categoryId !== "all" && entry.categoryId !== categoryId) return false;
    if (!wanted) return true;
    const words = [entry.referenceCode, entry.categoryName, entry.departmentName, entrySubject(entry), entry.remarks, "actorName" in entry ? entry.actorName : ""];
    return words.some((word) => word?.toLowerCase().includes(wanted));
  });
}

/** Totals of what still counts. A cancelled entry and the one that cancels it are both left out. */
export function sumEntries(entries: readonly Entry[]) {
  const totals = { cash_in: 0, expense: 0, handover: 0, adjustment: 0 };
  for (const entry of entries) {
    if ("effectiveStatus" in entry && entry.effectiveStatus && entry.effectiveStatus !== "effective") continue;
    totals[entry.type] += entry.type === "adjustment" ? cashEffect(entry) : entry.amountPaise;
  }
  return totals;
}
