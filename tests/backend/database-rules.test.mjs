import assert from "node:assert/strict";
import test from "node:test";
import { createTestDatabase } from "./helpers/database.mjs";
import { createRawLedger } from "./helpers/raw-ledger.mjs";

const DAY1 = "2026-12-28";
const DAY2 = "2026-12-29";

test("balances follow the clinic's example through a locked day", async (t) => {
  const ledger = await createRawLedger(t, await createTestDatabase(t));
  await ledger.cashIn(DAY1, 1, 3500000);
  await ledger.cashIn(DAY1, 2, 2500000, { reference: "B1" });
  await ledger.expense(DAY1, 500000);
  assert.deepEqual(await ledger.balances(), [[DAY1, 500000, 6000000]]);
  await ledger.handover(DAY1, 5000000);
  await ledger.handover(DAY1, 300000);
  await ledger.addDay(DAY2);
  assert.deepEqual(await ledger.balances(), [[DAY1, 500000, 700000], [DAY2, 700000, 700000]]);
  await ledger.submitDay(DAY1);
  await ledger.adjustment(DAY1, -10000);
  await ledger.lockDay(DAY1, { opening: 500000, expected: 700000, counted: 690000 });
  assert.deepEqual(await ledger.balances(), [[DAY2, 690000, 690000]]);
});

test("the database refuses to break the ledger rules, even as raw SQL", async (t) => {
  const testDb = await createTestDatabase(t);
  const ledger = await createRawLedger(t, testDb, 2000000);
  const { app } = ledger;
  const first = await ledger.cashIn(DAY1, 1, 100000);
  const batch = await ledger.cashIn(DAY1, 2, 200000, { reference: "B1" });
  await ledger.addDay(DAY2);
  await ledger.expense(DAY2, 100000);
  await ledger.insert("audit_logs", { business_date: DAY1, actor_name: "S", action: "login", entity_type: "session" });

  const refuses = async (label, action, pattern) =>
    t.test(label, () => assert.rejects(action, (error) => pattern.test(`${error.code} ${error.message} ${error.constraint ?? ""}`) || assert.fail(error)));

  await refuses("editing an amount", () => app.query("update cash_transactions set amount_paise = 1 where id = $1", [first]), /42501/);
  await refuses("deleting an entry", () => app.query("delete from cash_transactions where id = $1", [first]), /42501/);
  await refuses("editing as the owner role", () => testDb.ownerQuery("update cash_transactions set amount_paise = 1"), /append_only/);
  await refuses("deleting as the owner role", () => testDb.ownerQuery("delete from cash_transactions"), /append_only/);
  await refuses("zero amount", () => ledger.expense(DAY1, 0), /cash_transactions_amount/);
  await refuses("overspending", () => ledger.expense(DAY1, 99000000), /insufficient_cash/);
  await refuses("same batch reference in another case", () => ledger.cashIn(DAY1, 2, 100, { reference: " b1 " }), /batch_ref_uq/);
  await refuses("reversal before the original is superseded", () => ledger.cashIn(DAY1, 2, -200000, { reference: "B1", role: "reversal", corrects: batch }), /correction_does_not_match/);

  await app.query("update cash_transactions set is_superseded = true where id = $1", [batch]);
  await refuses("reversal of the wrong amount on an open day", () => ledger.cashIn(DAY1, 2, -1, { reference: "B1", role: "reversal", corrects: batch }), /correction_does_not_match/);
  await ledger.cashIn(DAY1, 2, -200000, { reference: "B1", role: "reversal", corrects: batch });
  await ledger.cashIn(DAY1, 2, 200000, { reference: "B1", role: "replacement", corrects: batch });
  const correction = { original_transaction_id: batch, kind: "reversal_only", reason: "typo", corrected_by_user_id: 1 };
  await ledger.insert("corrections", { ...correction, reference_code: "C1" });
  await refuses("correcting one entry twice", () => ledger.insert("corrections", { ...correction, reference_code: "C2" }), /corrections_original/);
  await refuses("a second reversal", () => ledger.cashIn(DAY1, 2, -200000, { reference: "B1", role: "reversal", corrects: batch }), /correction_uq/);

  await refuses("locking an open day directly", () => ledger.lockDay(DAY1, { opening: 2000000, expected: 2300000, counted: 2300000 }), /change_refused/);
  await ledger.submitDay(DAY1);
  await refuses("an entry on a submitted day", () => ledger.expense(DAY1, 100), /business_day_closed/);
  await refuses("locking without the adjustment entry", () => ledger.lockDay(DAY1, { opening: 2000000, expected: 2300000, counted: 2290000 }), /adjustment_entry_mismatch/);
  await ledger.submitDay(DAY2);
  await refuses("locking a newer day first", () => ledger.lockDay(DAY2, { opening: 2300000, expected: 2200000, counted: 2200000 }), /earlier_day_not_locked/);
  await ledger.lockDay(DAY1, { opening: 2000000, expected: 2300000, counted: 2300000 });
  await refuses("an entry on a locked day", () => ledger.expense(DAY1, 100), /business_day_closed/);
  await refuses("unlocking a day", () => app.query("update daily_closings set status = 'open' where business_date = $1", [DAY1]), /change_refused/);
  await refuses("a new day before a locked one", () => ledger.addDay("2026-12-27"), /change_refused/);

  const user = { username: "owner2", full_name: "Owner Two", role: "admin", password_hash: "x" };
  await refuses("a second owner", () => ledger.insert("users", user), /single_admin/);
  await refuses("the same username in another case", () => ledger.insert("users", { ...user, username: "STAFF01", role: "staff", department_id: 1 }), /username_key/);
  await refuses("a category from another department", () => ledger.insert("user_category_permissions", { user_id: 2, category_id: 2, department_id: 1, can_cash_in: true, can_expense: false }), /23503/);
  await refuses("deleting an audit row", () => app.query("delete from audit_logs"), /42501/);
  await refuses("deleting an audit row as the owner role", () => testDb.ownerQuery("delete from audit_logs"), /append_only/);
  await refuses("changing the first opening amount", () => app.query("update cash_counter set opening_balance_paise = 1"), /42501/);
});

test("every table has both ids, indexed links and row-level security", async (t) => {
  const { ownerQuery } = await createTestDatabase(t);
  const tables = await ownerQuery(`
    select c.relname as name, c.relrowsecurity as rls,
      exists (select 1 from pg_index i join pg_attribute a on a.attrelid = c.oid and a.attnum = i.indkey[0]
        where i.indrelid = c.oid and i.indisprimary and i.indnkeyatts = 1 and a.attname = 'id' and a.atttypid = 'bigint'::regtype) as has_id,
      exists (select 1 from pg_index i join pg_attribute a on a.attrelid = c.oid and a.attnum = i.indkey[0]
        where i.indrelid = c.oid and i.indisunique and i.indnkeyatts = 1 and a.attname = 'public_id' and a.atttypid = 'uuid'::regtype and a.attnotnull) as has_public_id
    from pg_class c where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace`);
  assert.equal(tables.length, 17);
  for (const table of tables) assert.deepEqual(table, { name: table.name, rls: true, has_id: true, has_public_id: true });

  const unindexed = await ownerQuery(`
    select conrelid::regclass::text as name, conname from pg_constraint f where contype = 'f' and not exists (
      select 1 from pg_index i where i.indrelid = f.conrelid and i.indkey[0] = any (f.conkey))`);
  assert.deepEqual(unindexed, []);

  const links = await ownerQuery("select distinct conrelid::regclass::text as a, confrelid::regclass::text as b from pg_constraint where contype = 'f' and conrelid <> confrelid");
  const reaches = (from, to, seen = new Set()) =>
    links.some((link) => link.a === from && (link.b === to || (!seen.has(link.b) && reaches(link.b, to, seen.add(link.b)))));
  assert.deepEqual(tables.filter((table) => reaches(table.name, table.name)), []);
});
