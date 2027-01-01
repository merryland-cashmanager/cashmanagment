import pg from "pg";
import { connectionOptions } from "@backend/db/connection";

/** Setup scripts connect as the database owner, never as the app's limited role. */
export async function withOwner(work) {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("Set MIGRATION_DATABASE_URL to the database owner's address.");
  const client = new pg.Client(connectionOptions(url, process.env.DATABASE_CA_CERT));
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}
