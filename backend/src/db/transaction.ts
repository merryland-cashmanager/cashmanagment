import "server-only";
import type { Database, Transaction } from "./client";

/** For anything that changes data. READ COMMITTED, so reads made after waiting for a lock see the newest data. */
export function writeTransaction<T>(db: Database, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(fn, { isolationLevel: "read committed" });
}

/** For a screen that needs several queries: all of them see the same moment. */
export function readSnapshot<T>(db: Database, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(fn, { isolationLevel: "repeatable read", accessMode: "read only" });
}
