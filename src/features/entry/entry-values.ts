import { parseSalesCount } from "@shared/contracts/cash-in";
import { CASH_IN_LIMITS } from "@shared/utils/limits";
import { parseRupeesToPaise } from "@shared/utils/money";

export type EntryType = "cash_in" | "expense";

export interface EntryValues {
  departmentId: string;
  categoryId: string;
  date: string;
  /** Why an earlier day is being added to. */
  reason: string;
  amount: string;
  batch: boolean;
  customer: string;
  reference: string;
  count: string;
  confirmed: boolean;
  purpose: string;
  recipient: string;
  remarks: string;
}

export type EntryErrors = Partial<Record<keyof EntryValues, string>>;

export const EMPTY_ENTRY: EntryValues = {
  departmentId: "",
  categoryId: "",
  date: "",
  reason: "",
  amount: "",
  batch: false,
  customer: "",
  reference: "",
  count: "",
  confirmed: false,
  purpose: "",
  recipient: "",
  remarks: "",
};

const TYPED = ["reason", "amount", "customer", "reference", "count", "purpose", "recipient", "remarks"] as const;

/** Whether leaving now would lose something the person wrote. */
export const hasTyped = (values: EntryValues) => values.confirmed || TYPED.some((field) => values[field].trim() !== "");

/** What still needs fixing, in the order the fields appear. The server checks all of it again. */
export function checkEntry(values: EntryValues, type: EntryType, today: string): { amountPaise: number; errors: EntryErrors } {
  const errors: EntryErrors = {};
  const amount = parseRupeesToPaise(values.amount);
  if (!amount.ok) errors.amount = amount.error;
  if (!values.departmentId) errors.departmentId = "Choose a department.";
  if (!values.categoryId) errors.categoryId = "Choose a category.";
  if (type === "expense") {
    if (!values.purpose.trim()) errors.purpose = "Enter what the money was spent on.";
  } else if (values.batch) {
    if (!values.reference.trim()) errors.reference = "Enter a reference for this batch.";
    if (parseSalesCount(values.count.trim()) === null) {
      errors.count = `Enter a whole number from 1 to ${CASH_IN_LIMITS.SALES_COUNT_MAX.toLocaleString("en-IN")}, or leave it blank.`;
    }
    if (!values.confirmed) errors.confirmed = "Tick this once you have checked.";
  } else if (!values.customer.trim()) {
    errors.customer = "Enter the customer or patient name.";
  }
  if (!values.date) errors.date = "Choose a day.";
  else if (values.date !== today && !values.reason.trim()) errors.reason = "Say why this was missed.";
  return { amountPaise: amount.ok ? amount.paise : 0, errors };
}
