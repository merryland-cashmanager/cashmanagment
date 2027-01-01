import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import test from "node:test";
import { createTestDatabase } from "./helpers/database.mjs";
import { createRawLedger } from "./helpers/raw-ledger.mjs";

const DAY = "2026-12-28";

test("20 expenses at once can never spend more cash than there is, even without the app's lock", async (t) => {
  const ledger = await createRawLedger(t, await createTestDatabase(t), 590000);
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => ledger.expense(DAY, 100000)));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 5);
  assert.ok(results.filter((result) => result.status === "rejected").every((result) => result.reason.message === "insufficient_cash"));
  assert.deepEqual(await ledger.balances(), [[DAY, 590000, 90000]]);
});

test("an entry that waited for a count to be submitted is refused", async (t) => {
  const ledger = await createRawLedger(t, await createTestDatabase(t));
  const counting = await ledger.app.connect();
  await counting.query("begin");
  await counting.query("update daily_closings set status = 'submitted' where business_date = $1", [DAY]);
  const late = assert.rejects(ledger.expense(DAY, 100), /business_day_closed/);
  await pause(150);
  await counting.query("commit");
  counting.release();
  await late;
});
