import type { AuditEventType } from "@shared/types/audit";
import { AUDIT_LABELS } from "@shared/utils/audit-labels";
import { formatINR } from "@shared/utils/money";

/** The actions whose label contains the searched text. */
export const actionsMatching = (text: string) =>
  Object.entries(AUDIT_LABELS)
    .filter(([, label]) => label.toLowerCase().includes(text.toLowerCase()))
    .map(([action]) => action);

export function auditSummary(action: AuditEventType, entityLabel: string | null, after: Record<string, unknown> | null): string {
  const amount = typeof after?.amountPaise === "number" ? formatINR(after.amountPaise) : null;
  return [AUDIT_LABELS[action] ?? action, entityLabel, amount].filter(Boolean).join(" · ");
}
