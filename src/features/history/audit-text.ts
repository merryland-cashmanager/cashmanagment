import type { AuditEvent } from "@shared/types/audit";
import { formatBusinessDate, isValidBusinessDate } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";

/** Recorded facts that mean something to the owner. Anything not listed is left out. */
const FACTS: Record<string, string> = {
  amountPaise: "Amount",
  netBalanceDeltaPaise: "Effect on cash",
  openingPaise: "Opening cash",
  openingBalancePaise: "Opening cash",
  openingBusinessDate: "First day",
  countedPaise: "Cash counted",
  expectedPaise: "Should have been",
  differencePaise: "Difference",
  verifiedCountPaise: "Final cash",
  adjustmentPaise: "Difference",
  sourceDate: "Because of a change on",
  sourceName: "Handed over by",
  name: "Name",
  username: "Username",
  departmentName: "Department",
  categoryName: "Category",
  assignedCategories: "Can record",
  usage: "Used for",
  active: "Account or category",
  relatedReferences: "Entries",
};
const USAGE: Record<string, string> = { both: "Cash In and Expense", cash_in: "Cash In", expense: "Expense" };

function asText(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (field.endsWith("Paise")) return typeof value === "number" ? formatINR(value) : "";
  if (field === "usage") return USAGE[String(value)] ?? String(value);
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "Nothing";
  return isValidBusinessDate(String(value)) ? formatBusinessDate(String(value)) : String(value);
}

/** What the change did, one line per fact: the old value only when it differs. */
export function auditFacts({ beforeValues: before = {}, afterValues: after = {} }: Pick<AuditEvent, "beforeValues" | "afterValues">): { label: string; from: string; to: string }[] {
  return Object.keys(FACTS)
    .filter((field) => field in before || field in after)
    .map((field) => {
      const from = asText(field, before[field]);
      const to = field in after ? asText(field, after[field]) : from;
      return { label: FACTS[field], from: from === to ? "" : from, to };
    })
    .filter((fact) => fact.from || fact.to);
}

/** The entry, person or day it was about. */
export const auditSubject = (label: string | undefined) => (label && isValidBusinessDate(label) ? formatBusinessDate(label) : (label ?? ""));
