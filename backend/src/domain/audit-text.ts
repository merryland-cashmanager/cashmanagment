import type { AuditEventType } from "@shared/types/audit";
import { formatINR } from "@shared/utils/money";

export const AUDIT_LABELS: Record<AuditEventType, string> = {
  opening_cash_set: "Opening Cash Set",
  owner_password_reset: "Owner Password Reset",
  login: "Signed In",
  logout: "Signed Out",
  session_revoked: "Sessions Ended",
  access_denied: "Access Denied",
  cash_in_created: "Cash In Recorded",
  expense_created: "Expense Recorded",
  handover_created: "Cash Handover Recorded",
  closing_submitted: "Closing Count Submitted",
  closing_recount_requested: "Recount Requested",
  closing_resubmitted: "Closing Count Resubmitted",
  closing_verified_locked: "Closing Verified and Locked",
  closing_adjustment_created: "Closing Adjustment Recorded",
  opening_balance_reconciled: "Opening Balance Updated",
  correction_requested: "Correction Requested",
  correction_request_rejected: "Correction Request Rejected",
  correction_committed: "Correction Saved",
  reversal_created: "Reversal Recorded",
  replacement_created: "Replacement Recorded",
  staff_account_created: "Staff Account Created",
  staff_details_updated: "Staff Details Updated",
  staff_password_reset: "Staff Password Reset",
  staff_activated: "Staff Activated",
  staff_deactivated: "Staff Deactivated",
  staff_department_changed: "Staff Department Changed",
  staff_categories_updated: "Staff Categories Updated",
  category_created: "Category Created",
  category_updated: "Category Updated",
  category_activated: "Category Activated",
  category_deactivated: "Category Deactivated",
};

/** The actions whose label contains the searched text. */
export const actionsMatching = (text: string) =>
  Object.entries(AUDIT_LABELS)
    .filter(([, label]) => label.toLowerCase().includes(text.toLowerCase()))
    .map(([action]) => action);

export function auditSummary(action: AuditEventType, entityLabel: string | null, after: Record<string, unknown> | null): string {
  const amount = typeof after?.amountPaise === "number" ? formatINR(after.amountPaise) : null;
  return [AUDIT_LABELS[action] ?? action, entityLabel, amount].filter(Boolean).join(" · ");
}
