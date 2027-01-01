import "server-only";
import { getDatabase, type Database } from "../db/client";
import type { Clock } from "../types/context";
import type { ReceiptStorage } from "../types/receipt-storage";
import { createReceiptStorage } from "./receipt-storage";

/** The outside world: the database, the time and the photo storage. */
export interface Runtime {
  db: Database;
  clock: Clock;
  storage: ReceiptStorage;
}

let runtime: Runtime | undefined;

export function getRuntime(): Runtime {
  runtime ??= { db: getDatabase(), clock: () => new Date(), storage: createReceiptStorage() };
  return runtime;
}

/** Tests bring their own database, clock and storage. */
export function setRuntime(next: Runtime): void {
  runtime = next;
}
