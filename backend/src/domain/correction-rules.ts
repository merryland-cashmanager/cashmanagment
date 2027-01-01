import type { Category, Department } from "@shared/types/catalog";
import type { TransactionCorrectionFields } from "@shared/types/transaction";
import { CORRECTION_LIMITS } from "@shared/utils/limits";
import { parseRupeesToPaise } from "@shared/utils/money";
import { appError, invalidInput } from "../core/errors";
import type { UserRecord } from "../types/catalog";
import type { TransactionRecord } from "../types/ledger";
import { SHARED_COUNTER_LABEL, staffSourceLabel } from "@shared/utils/handover-sources";

/** What the person typed. A field left out keeps the original; an empty recipient or remark clears it. */
export interface CorrectionDraft {
  kind: "reversal_and_replacement" | "reversal_only";
  amountInput?: string;
  categoryId?: string;
  customerName?: string;
  consolidatedReference?: string;
  salesCountInput?: string;
  purpose?: string;
  recipient?: string;
  handoverSourceKey?: string;
  remarks?: string;
}

export interface CorrectionCatalog {
  categories: readonly Category[];
  departments: readonly Department[];
  users: readonly UserRecord[];
}

function required(value: string | undefined, label: string, max: number): string {
  const text = (value ?? "").trim();
  if (!text) throw invalidInput(`${label} is required.`);
  if (text.length > max) throw invalidInput(`${label} must be ${max} characters or fewer.`);
  return text;
}

function optional(value: string, label: string, max: number): string {
  const text = value.trim();
  if (text.length > max) throw invalidInput(`${label} must be ${max} characters or fewer.`);
  return text;
}

export function requireCorrectable(original: Pick<TransactionRecord, "type" | "entryRole" | "isSuperseded">): void {
  if (original.type === "adjustment") throw appError("forbidden", "Closing adjustments can't be corrected.");
  if (original.entryRole === "reversal") throw appError("conflict", "Reversal entries can't be corrected.");
  if (original.isSuperseded) throw appError("conflict", "This entry was already corrected. Correct its replacement instead.");
}

function categoryFields(original: TransactionRecord, draft: CorrectionDraft, catalog: CorrectionCatalog): string {
  const categoryId = draft.categoryId ?? (original.categoryId as string);
  if (categoryId === original.categoryId) return categoryId;
  const category = catalog.categories.find((item) => item.id === categoryId);
  const type = original.type as "cash_in" | "expense";
  if (!category?.active || category.departmentId !== original.departmentId || !category.allowedTransactionTypes.includes(type)) {
    throw appError("forbidden", "That category can't be used for this kind of entry.");
  }
  return categoryId;
}

function cashInFields(original: TransactionRecord, draft: CorrectionDraft): TransactionCorrectionFields {
  if (original.collectionMode === "individual") {
    return { collectionMode: "individual", customerName: required(draft.customerName ?? original.customerName ?? "", "Customer / patient name", CORRECTION_LIMITS.CUSTOMER_NAME_MAX) };
  }
  const consolidatedReference = required(draft.consolidatedReference ?? original.consolidatedReference ?? "", "Consolidated collection reference", CORRECTION_LIMITS.CONSOLIDATED_REF_MAX);
  const text = (draft.salesCountInput ?? (original.salesCount === null ? "" : String(original.salesCount))).trim();
  const count = text ? Number(text) : undefined;
  if (count !== undefined && (!/^\d+$/.test(text) || count < 1 || count > CORRECTION_LIMITS.MAX_SALES_COUNT)) {
    throw invalidInput(`Sales count must be between 1 and ${CORRECTION_LIMITS.MAX_SALES_COUNT}.`);
  }
  return { collectionMode: "consolidated", consolidatedReference, salesCount: count };
}

function sourceFields(original: TransactionRecord, draft: CorrectionDraft, catalog: CorrectionCatalog): TransactionCorrectionFields {
  const key = draft.handoverSourceKey?.trim();
  if (!key) return {};
  if (key === "shared_counter") return { handoverSourceType: "shared_counter", sourceReference: SHARED_COUNTER_LABEL };
  const staff = catalog.users.find((user) => `staff:${user.id}` === key && user.role === "staff");
  if (!staff) throw invalidInput("Choose a valid handover source.");
  return { handoverSourceType: "staff", handoverSourceUserId: staff.id, sourceReference: staffSourceLabel(staff, catalog.departments) };
}

/** The values the replacement entry will have. Throws when something is wrong or nothing changes. */
export function validateCorrectedFields(original: TransactionRecord, draft: CorrectionDraft, catalog: CorrectionCatalog): TransactionCorrectionFields {
  if (draft.kind === "reversal_only") return {};
  let amountPaise = original.amountPaise;
  if (draft.amountInput?.trim()) {
    const parsed = parseRupeesToPaise(draft.amountInput);
    if (!parsed.ok) throw invalidInput(parsed.error);
    amountPaise = parsed.paise;
  }
  const fields: TransactionCorrectionFields = {
    amountPaise,
    remarks: optional(draft.remarks ?? original.remarks ?? "", "Remarks", CORRECTION_LIMITS.REMARKS_MAX),
  };
  if (original.type === "cash_in" || original.type === "expense") fields.categoryId = categoryFields(original, draft, catalog);
  if (original.type === "cash_in") Object.assign(fields, cashInFields(original, draft));
  if (original.type === "expense") {
    fields.purpose = required(draft.purpose ?? original.purpose ?? "", "Expense purpose", CORRECTION_LIMITS.PURPOSE_MAX);
    fields.recipient = optional(draft.recipient ?? original.recipient ?? "", "Recipient", CORRECTION_LIMITS.RECIPIENT_MAX);
  }
  if (original.type === "handover") Object.assign(fields, sourceFields(original, draft, catalog));

  const before: Record<keyof TransactionCorrectionFields, unknown> = {
    amountPaise: original.amountPaise, categoryId: original.categoryId ?? undefined, collectionMode: original.collectionMode ?? undefined,
    customerName: original.customerName ?? undefined, consolidatedReference: original.consolidatedReference ?? undefined,
    salesCount: original.salesCount ?? undefined, purpose: original.purpose ?? undefined, recipient: original.recipient ?? "",
    handoverSourceType: original.handoverSourceType ?? undefined, handoverSourceUserId: original.handoverSourceUserId ?? undefined,
    sourceReference: original.handoverSourceName ?? undefined, remarks: original.remarks ?? "",
  };
  const changed = (Object.keys(fields) as (keyof TransactionCorrectionFields)[]).some((name) => fields[name] !== before[name]);
  if (!changed) throw invalidInput("Change at least one field, or choose to reverse the entry only.");
  return fields;
}

/** How the day's cash moves when an entry is replaced (or just reversed). */
export function correctionDeltas(original: Pick<TransactionRecord, "type" | "amountPaise">, fields: TransactionCorrectionFields, kind: CorrectionDraft["kind"]) {
  const sign = original.type === "cash_in" ? 1 : -1;
  const reversalDeltaPaise = -sign * original.amountPaise;
  const replacementDeltaPaise = kind === "reversal_only" ? 0 : sign * (fields.amountPaise ?? original.amountPaise);
  return { reversalDeltaPaise, replacementDeltaPaise, netBalanceDeltaPaise: reversalDeltaPaise + replacementDeltaPaise };
}

/** How a correction moves the counter. Only cash in adds to it. */
export const netDeltaOf = (type: string, originalPaise: number, replacementPaise: number) =>
  (type === "cash_in" ? 1 : -1) * (replacementPaise - originalPaise);
