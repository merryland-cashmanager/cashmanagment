import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { requireEnoughCash } from "@backend/domain/balance";
import { insertTransaction, nextReferenceCode } from "@backend/queries/transaction";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import { ensureDay } from "@backend/queries/closing";
import { createClinic, ist, refusal, TODAY } from "./helpers/clinic.mjs";
import { holdCounter } from "./helpers/entries.mjs";

const TOMORROW = "2026-12-30";

async function setup(t) {
  const clinic = await createClinic(t);
  /** The smallest possible save: one cash expense. */
  const spend = async (person, amountPaise, { key = randomUUID(), openedBusinessDate = TODAY, fail = false } = {}) => {
    const ctx = await clinic.as(person);
    return runLedgerWrite(ctx, {
      action: "test_expense", idempotencyKey: key, payload: { amountPaise }, openedBusinessDate,
      write: async ({ tx, actor, today, now }) => {
        await ensureDay(tx, today);
        const entry = await insertTransaction(tx, {
          referenceCode: await nextReferenceCode(tx, "CT-EX"), businessDate: today, recordedAt: now, type: "expense", amountPaise,
          actorId: actor.id, recordedById: actor.id, actorName: actor.name,
          departmentId: clinic.ids.wellness, departmentName: "Wellness", categoryId: clinic.ids.yoga, categoryName: "Yoga", purpose: "Test",
        });
        if (fail) throw new Error("failed after writing");
        return { resultId: entry.id };
      },
      load: async (tx, resultId) => ({ id: resultId }),
    });
  };
  const revision = async () => (await clinic.ownerQuery("select ledger_revision as n from cash_counter"))[0].n;
  return { ...clinic, spend, revision };
}

test("ten identical requests at once save one entry", async (t) => {
  const { spend, count, revision, signInAs } = await setup(t);
  await signInAs("aarav");
  const key = randomUUID();
  const results = await Promise.all(Array.from({ length: 10 }, () => spend("aarav", 1000, { key })));
  assert.equal(results.filter((result) => result.wasIdempotentReplay).length, 9);
  assert.equal(new Set(results.map((result) => result.id)).size, 1);
  assert.equal(await count("cash_transactions"), 1);
  assert.equal(await revision(), 1);
});

test("the same key with different content is refused, but another person may use it", async (t) => {
  const { spend, count } = await setup(t);
  const key = randomUUID();
  await spend("aarav", 1000, { key });
  assert.equal(await refusal(spend("aarav", 2000, { key })), "duplicate_submission");
  await spend("admin", 2000, { key });
  assert.equal(await count("cash_transactions"), 2);
  assert.equal(await refusal(spend("aarav", 1000, { key: "short" })), "invalid_input");
});

test("retrying just after midnight finds the entry already saved", async (t) => {
  const { spend, clock } = await setup(t);
  clock.set(ist(TODAY, "23:59"));
  const key = randomUUID();
  const first = await spend("aarav", 1000, { key });
  clock.set(ist(TOMORROW, "00:01"));
  const retry = await spend("aarav", 1000, { key });
  assert.deepEqual([retry.id, retry.wasIdempotentReplay], [first.id, true]);
  assert.equal(await refusal(spend("aarav", 1000)), "date_rollover");
});

test("a save that waited past midnight is refused", async (t) => {
  const { spend, clock, ownerUrl, count, signInAs } = await setup(t);
  clock.set(ist(TODAY, "23:59:59"));
  await signInAs("aarav");
  const counter = await holdCounter(ownerUrl);
  const pending = refusal(spend("aarav", 1000));
  await counter.waitForQueue();
  clock.set(ist(TOMORROW, "00:00:01"));
  await counter.release();
  assert.equal(await pending, "date_rollover");
  assert.equal(await count("cash_transactions"), 0);
});

test("someone signed out or closed while waiting saves nothing", async (t) => {
  const { spend, ownerUrl, count, signInAs } = await setup(t);
  for (const [person, change] of [
    ["aarav", "update user_sessions set revoked_at = clock_timestamp()"],
    ["priya", "update users set is_active = false where username = 'staff02'"],
    ["admin", "update users set version = version + 1 where role = 'admin'"],
  ]) {
    await signInAs(person);
    const counter = await holdCounter(ownerUrl);
    const pending = refusal(spend(person, 1000));
    await counter.waitForQueue();
    await counter.query(change);
    await counter.release();
    assert.equal(await pending, "unauthenticated", person);
  }
  assert.equal(await count("cash_transactions"), 0);
});

test("a save that fails halfway leaves nothing behind", async (t) => {
  const { spend, count, revision } = await setup(t);
  const key = randomUUID();
  await assert.rejects(spend("aarav", 1000, { key, fail: true }), /failed after writing/);
  assert.deepEqual([await count("cash_transactions"), await count("idempotency_keys"), await count("daily_closings"), await revision()], [0, 0, 0, 0]);
  await spend("aarav", 1000, { key });
  assert.equal(await count("cash_transactions", "reference_code = 'CT-EX-101'"), 1, "the reference number wasn't used up");
});

test("cash must be enough on every later open day, not just at the end", async () => {
  const day = (businessDate, expectedPaise) => ({ businessDate, status: "open", openingPaise: 0, cashInPaise: 0, expensePaise: 0, handoverPaise: 0, expectedPaise });
  const days = [day("2026-12-27", 1000), day("2026-12-28", 300), day("2026-12-29", 5000)];
  assert.equal(await refusal((async () => requireEnoughCash(days, "2026-12-27", -400))()), "insufficient_balance");
  assert.doesNotThrow(() => requireEnoughCash(days, "2026-12-27", -300));
  assert.doesNotThrow(() => requireEnoughCash(days, "2026-12-29", -5000));
});
