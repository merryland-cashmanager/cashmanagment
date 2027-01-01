// Fills a LOCAL database for development. Passwords come from SEED_ADMIN_PASSWORD and SEED_STAFF_PASSWORD.
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { hashPassword } from "@backend/core/password";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { checkPassword, createOwner, setOpeningCash } from "./setup-data.mjs";

export async function seedLocal(client, { adminPassword, staffPassword }) {
  checkPassword(staffPassword);
  await createOwner(client, { username: "owner", name: "Meera Nair", password: adminPassword });
  await setOpeningCash(client, { date: getCurrentBusinessDateIST(), amount: "15000" });
  const passwordHash = await hashPassword(staffPassword);
  for (const [username, name, code] of [["staff01", "Aarav Menon", "wellness"], ["staff02", "Priya Pillai", "pharmacy"]]) {
    await client.query(
      "insert into users (public_id, username, full_name, role, department_id, password_hash) select $1, $2, $3, 'staff', id, $5 from departments where code = $4",
      [randomUUID(), username, name, code, passwordHash],
    );
    await client.query(
      `insert into user_category_permissions (public_id, user_id, category_id, department_id, can_cash_in, can_expense)
       select gen_random_uuid(), u.id, c.id, c.department_id, c.allows_cash_in, c.allows_expense
       from users u join categories c on c.department_id = u.department_id where u.username = $1`,
      [username],
    );
  }
}

async function main() {
  const url = process.env.MIGRATION_DATABASE_URL ?? "";
  if (!["localhost", "127.0.0.1", "[::1]"].includes(URL.parse(url)?.hostname ?? "")) {
    throw new Error("Set MIGRATION_DATABASE_URL to a database on this machine. The seed never runs anywhere else.");
  }
  const client = new pg.Client(url);
  await client.connect();
  try {
    await seedLocal(client, { adminPassword: process.env.SEED_ADMIN_PASSWORD ?? "", staffPassword: process.env.SEED_STAFF_PASSWORD ?? "" });
    console.log("Seeded: owner, staff01, staff02 and ₹15,000 opening cash.");
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
