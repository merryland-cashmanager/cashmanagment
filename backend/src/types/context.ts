import type { DepartmentCode, UserRole } from "@shared/types/auth";
import type { AuditEvent, AuditEventType } from "@shared/types/audit";
import type { Database, Transaction } from "../db/client";
import type { ReceiptStorage } from "./receipt-storage";

/** Who is making this request, loaded from the session on the server. All ids are public UUIDs. */
export interface Actor {
  id: string;
  sessionId: string;
  username: string;
  name: string;
  role: UserRole;
  departmentId: string | null;
  departmentName: string | null;
  departmentCode: DepartmentCode | null;
  version: number;
  signedInAt: string;
  lastSeenAt: string;
}

export type Clock = () => Date;

/** What every service gets. */
export interface ActionContext {
  db: Database;
  clock: Clock;
  storage: ReceiptStorage;
  actor: Actor;
  ip: string | null;
}

/** What a write gets once it holds the counter lock. */
export interface WriteContext {
  tx: Transaction;
  actor: Actor;
  now: Date;
  /** Business date in India, read after the lock. */
  today: string;
  /** The ledger's version before this save. */
  ledgerRevision: number;
  /** Links the audit rows of one save. */
  correlationId: string;
  ip: string | null;
}

/** Who and when, for an audit row. `actor` is null when the system acts by itself. */
export type AuditSource = Omit<WriteContext, "actor" | "ledgerRevision"> & { actor: Pick<Actor, "id" | "name"> | null };

export interface AuditEntry {
  action: AuditEventType;
  entityType: AuditEvent["entityType"];
  entityId: string | null;
  entityLabel?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  reason?: string | null;
  /** The business day this is about, when it isn't today. */
  businessDate?: string;
}
