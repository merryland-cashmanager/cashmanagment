import "server-only";
import { getDatabase, type Database } from "../db/client";
import type { Clock } from "../types/context";

/** The outside world: the database and the time. */
export interface Runtime {
  db: Database;
  clock: Clock;
}

let runtime: Runtime | undefined;

export function getRuntime(): Runtime {
  runtime ??= { db: getDatabase(), clock: () => new Date() };
  return runtime;
}

/** Tests bring their own database and clock. */
export function setRuntime(next: Runtime): void {
  runtime = next;
}
