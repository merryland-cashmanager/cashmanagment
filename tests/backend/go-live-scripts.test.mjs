import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import { signInRoute } from "@backend/routes/auth";
import { setRuntime } from "@backend/core/runtime";
import { createMemoryStorage } from "@backend/core/receipt-storage";
import { createOwner, resetOwnerPassword, setOpeningCash } from "../../scripts/setup-data.mjs";
import { seedLocal } from "../../scripts/seed-local.mjs";
import "./helpers/clinic.mjs"; // settings
import { createTestDatabase } from "./helpers/database.mjs";

const PASSWORD = "correct horse battery";

async function setup(t) {
  const testDb = await createTestDatabase(t);
  const client = new pg.Client(testDb.ownerUrl);
  await client.connect();
  // The test database is dropped first, which closes this connection for us.
  client.on("error", () => {});
  setRuntime({ db: testDb.db, clock: () => new Date(), storage: createMemoryStorage() });
  const signIn = (username, password = PASSWORD) =>
    signInRoute(new Request("http://localhost:3000/api/auth/sign-in", { method: "POST", headers: { origin: "http://localhost:3000" }, body: JSON.stringify({ username, password }) }));
  const rows = async (sql) => (await testDb.ownerQuery(sql));
  return { ...testDb, client, signIn, rows };
}

test("the owner account is created once and can sign in", async (t) => {
  const { client, signIn, rows } = await setup(t);
  await assert.rejects(createOwner(client, { username: "owner", name: "Meera Nair", password: "short" }), /at least/);
  await createOwner(client, { username: "owner", name: "Meera Nair", password: PASSWORD });
  assert.equal((await signIn("owner")).status, 200);
  await assert.rejects(createOwner(client, { username: "other", name: "Other Person", password: PASSWORD }), /already/);
  assert.equal((await rows("select 1 from users")).length, 1);
});

test("a lost owner password can be replaced, which signs the owner out everywhere", async (t) => {
  const { client, signIn, rows } = await setup(t);
  await assert.rejects(resetOwnerPassword(client, "a new long password"), /no owner/);
  await createOwner(client, { username: "owner", name: "Meera Nair", password: PASSWORD });
  await signIn("owner");
  await assert.rejects(resetOwnerPassword(client, "short"), /at least/);
  await resetOwnerPassword(client, "a new long password");
  assert.equal((await rows("select 1 from user_sessions where revoked_at is null")).length, 0);
  assert.equal((await rows("select 1 from audit_logs where action = 'owner_password_reset'")).length, 1);
  assert.equal((await signIn("owner")).status, 401);
  assert.equal((await signIn("owner", "a new long password")).status, 200);
});

test("opening cash is set once, with the lists the counter needs and an audit row", async (t) => {
  const { client, rows } = await setup(t);
  await assert.rejects(setOpeningCash(client, { date: "2026-02-30", amount: "100" }), /date/);
  await assert.rejects(setOpeningCash(client, { date: "2999-01-01", amount: "100" }), /date/);
  await assert.rejects(setOpeningCash(client, { date: "2026-12-01", amount: "abc" }));
  assert.equal((await setOpeningCash(client, { date: "2026-12-01", amount: "15,000.50" })).paise, 1500050);
  assert.deepEqual((await rows("select opening_balance_paise::int as paise from cash_counter")), [{ paise: 1500050 }]);
  assert.equal((await rows("select 1 from departments")).length, 2);
  assert.equal((await rows("select 1 from categories")).length, 8);
  assert.equal((await rows("select 1 from document_sequences")).length, 8);
  assert.equal((await rows("select 1 from audit_logs where action = 'opening_cash_set'")).length, 1);
  await assert.rejects(setOpeningCash(client, { date: "2026-12-01", amount: "1" }), /already/);
});

test("the local seed makes three people who can sign in", async (t) => {
  const { client, signIn } = await setup(t);
  await seedLocal(client, { adminPassword: PASSWORD, staffPassword: PASSWORD });
  for (const username of ["owner", "staff01", "staff02"]) assert.equal((await signIn(username)).status, 200, username);
});
