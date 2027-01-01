import type { UserRole } from "@shared/types/auth";
import type { HistoryDatePreset } from "@shared/types/history";

export type AuditEventType =
  | "opening_cash_set"
  | "owner_password_reset"
  | "own_password_changed"
  | "login"
  | "logout"
  | "session_revoked"
  | "access_denied"
  | "cash_in_created"
  | "expense_created"
  | "handover_created"
  | "closing_submitted"
  | "closing_recount_requested"
  | "closing_resubmitted"
  | "closing_verified_locked"
  | "closing_adjustment_created"
  | "opening_balance_reconciled"
  | "correction_requested"
  | "correction_request_rejected"
  | "correction_committed"
  | "reversal_created"
  | "replacement_created"
  | "staff_account_created"
  | "staff_details_updated"
  | "staff_password_reset"
  | "staff_activated"
  | "staff_deactivated"
  | "staff_department_changed"
  | "staff_categories_updated"
  | "category_created"
  | "category_updated"
  | "category_activated"
  | "category_deactivated";

export interface AuditEvent {
  id: string;
  eventType: AuditEventType;
  entityType:
    | "session"
    | "transaction"
    | "closing"
    | "correction_request"
    | "correction_operation"
    | "staff_account"
    | "category"
    | "cash_counter";
  entityId: string;
  entityReferenceCode?: string;
  businessDate: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  occurredAt: string;
  action: string;
  summary: string;
  reason?: string;
  beforeValues?: Record<string, unknown>;
  afterValues?: Record<string, unknown>;
  relatedTransactionIds?: readonly string[];
  relatedTransactionRefs?: readonly string[];
  correctionRequestId?: string;
  correctionOperationId?: string;
  closingId?: string;
  correlationId?: string;
}

export interface AdminAuditTrailFilters {
  datePreset: HistoryDatePreset;
  fromDate: string;
  toDate: string;
  actorUserId: string;
  eventType: "all" | AuditEventType;
  searchQuery: string;
  page: number;
  pageSize: number;
}

export interface AdminAuditTrailResult {
  currentBusinessDate: string;
  resolvedFromDate: string;
  resolvedToDate: string;
  events: readonly AuditEvent[];
  totalMatchedCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  actors: readonly { id: string; name: string; role: UserRole }[];
}
