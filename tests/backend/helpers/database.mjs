import { createHash, randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { createDatabase } from "@backend/db/client";

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54330/postgres";
const APP_PASSWORD = "cashtrack_app";
const migrationsFolder = fileURLToPath(new URL("../../../backend/src/db/migrations", import.meta.url));

function urlFor(database, user) {
  const url = new URL(ADMIN_URL);
  url.pathname = `/${database}`;
  if (user) {
    url.username = user;
    url.password = APP_PASSWORD;
  }
  return url.href;
}

async function run(database, fn) {
  const client = new pg.Client(urlFor(database));
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** One migrated template per version of the migrations, copied for every test. */
async function ensureTemplate() {
  const hash = createHash("sha256");
  for (const file of readdirSync(migrationsFolder).filter((name) => name.endsWith(".sql")).sort()) {
    hash.update(readFileSync(`${migrationsFolder}/${file}`));
  }
  const template = `cashtrack_template_${hash.digest("hex").slice(0, 12)}`;
  await run("postgres", async (admin) => {
    const { rowCount } = await admin.query("select 1 from pg_database where datname = $1", [template]);
    if (rowCount) return;
    const building = `${template}_building`;
    await admin.query(`drop database if exists ${building} with (force)`);
    await admin.query(`create database ${building}`);
    await run(building, (client) => migrate(drizzle(client), { migrationsFolder }));
    await admin.query(`alter role cashtrack_app login password '${APP_PASSWORD}'`);
    await admin.query(`alter database ${building} rename to ${template}`);
  });
  return template;
}

let template;

/** A fresh database for one test: `db` connects as the app's limited role, `ownerQuery` as the owner. */
export async function createTestDatabase(t) {
  template ??= ensureTemplate();
  const name = `cashtrack_test_${randomBytes(6).toString("hex")}`;
  const source = await template;
  await run("postgres", (admin) => admin.query(`create database ${name} template ${source}`));
  const owner = new pg.Pool({ connectionString: urlFor(name), max: 2 });
  const appUrl = urlFor(name, "cashtrack_app");
  const { db, close } = createDatabase(appUrl);
  t.after(async () => {
    await close();
    await owner.end();
    await run("postgres", async (admin) => {
      // Closed connections take a moment to leave; dropping them by force would fail the test that just passed.
      for (let i = 0; i < 100; i++) {
        const { rowCount } = await admin.query("select 1 from pg_stat_activity where datname = $1", [name]);
        if (!rowCount) break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      await admin.query(`drop database ${name} with (force)`);
    });
  });
  return { db, appUrl, ownerUrl: urlFor(name), ownerQuery: async (sql, params) => (await owner.query(sql, params)).rows };
}
