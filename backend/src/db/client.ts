import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { readEnv } from "../core/env";
import { connectionOptions } from "./connection";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const POOL_SIZE = 5;
const BIGINT_OID = 20;

// Money and ids are bigint in Postgres. pg returns those as text; every value we store fits a safe integer.
pg.types.setTypeParser(BIGINT_OID, (text) => {
  const value = Number(text);
  if (!Number.isSafeInteger(value)) throw new RangeError("A database number is too large to be exact.");
  return value;
});

export function createDatabase(url: string, ca?: string): { db: Database; close(): Promise<void> } {
  const pool = new pg.Pool({ ...connectionOptions(url, ca), max: POOL_SIZE, connectionTimeoutMillis: 10_000 });
  // An idle connection dropped by the server must not crash the process. Driver messages can hold the URL, so log the code only.
  pool.on("error", (error: Error & { code?: string }) => {
    console.error(JSON.stringify({ message: "database_connection_lost", code: error.code ?? null }));
  });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

let shared: Database | undefined;

export function getDatabase(): Database {
  if (!shared) {
    const { databaseUrl, databaseCa } = readEnv();
    shared = createDatabase(databaseUrl, databaseCa).db;
  }
  return shared;
}
