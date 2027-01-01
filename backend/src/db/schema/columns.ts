import { sql } from "drizzle-orm";
import { bigint, customType, timestamp, uuid } from "drizzle-orm/pg-core";

/** Internal key for joins. Never leaves the queries folder. */
export const internalId = () => bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity();

/** The only id that services, APIs and the browser see. */
export const publicId = () => uuid("public_id").notNull().unique();

export const reference = (name: string) => bigint(name, { mode: "number" });
export const paise = (name: string) => bigint(name, { mode: "number" });
export const instant = (name: string) => timestamp(name, { withTimezone: true });

/** clock_timestamp(), not now(): now() is when the transaction started, before it waited for the lock. */
export const recordedNow = (name: string) => instant(name).notNull().default(sql`clock_timestamp()`);

export const bytes = customType<{ data: Buffer }>({ dataType: () => "bytea" });
