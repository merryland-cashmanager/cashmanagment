// Applies the database migrations. Run as the database owner.
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { withOwner } from "./connect.mjs";

await withOwner((client) => migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL("../backend/src/db/migrations", import.meta.url)) }));
console.log("Database is up to date.");
