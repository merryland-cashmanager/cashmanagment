import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createCashInRoute } from "@backend/routes/cash-in";
import { entryOptionsRoute, previewEntryRoute } from "@backend/routes/entries";
import { setCategoryActivationRoute } from "@backend/routes/categories";
import { updateStaffRoute } from "@backend/routes/staff";
import { createClinic, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers, holdCounter } from "./helpers/entries.mjs";

const DAY1 = "2026-12-27";
const DAY2 = "2026-12-28";

async function setup(t, options) {
  const clinic = await createClinic(t, options);
  return { ...clinic, ...entryHelpers(clinic) };
}

test("F5 staff record cash in, and everyone's balance includes it", async (t) => {
  const { cashIn, ids, balance, audits, ownerQuery } = await setup(t);
  const { status, body } = await cashIn("2,500.50", { remarks: " Morning " }, { person: "aarav" });
  assert.equal(status, 200);
  const { transaction, sharedCounter, wasIdempotentReplay } = body.data;
  assert.deepEqual(
    [transaction.amountPaise, transaction.referenceCode, transaction.categoryName, transaction.customerName, transaction.remarks, transaction.businessDate],
    [250050, "CT-IN-101", "Yoga", "Guest", "Morning", TODAY],
  );
  assert.deepEqual([sharedCounter.openingBalancePaise, sharedCounter.totalCashInPaise, sharedCounter.sharedCashBalancePaise], [1000000, 250050, 1250050]);
  assert.equal(wasIdempotentReplay, false);
  assert.equal(await balance(), 1250050);
  const [row] = await ownerQuery("select actor_name, category_name, department_name from cash_transactions");
  assert.deepEqual(row, { actor_name: "Aarav Menon", category_name: "Yoga", department_name: "Wellness & Treatment" });
  const [audit] = await audits("cash_in_created");
  assert.deepEqual([audit.entity_label, audit.after_values.amountPaise, audit.entity_public_id], ["CT-IN-101", 250050, transaction.id]);
  assert.doesNotMatch(JSON.stringify(audit), /Guest/);
  assert.ok(ids);
});

test("the server reads Indian amounts exactly and refuses anything unclear", async (t) => {
  const { cashIn, count } = await setup(t);
  assert.equal((await cashIn("1,50,000.50")).body.data.transaction.amountPaise, 15000050);
  assert.equal((await cashIn("0.01")).body.data.transaction.amountPaise, 1);
  for (const amount of ["10.005", "1e5", "-5", "0", "10,000,000,000", "", "1,2", "NaN"]) assert.equal(code(await cashIn(amount)), "invalid_input", amount);
  assert.equal(await count("cash_transactions"), 2);
});

test("a lost reply and a retry give one entry", async (t) => {
  const { cashIn, count } = await setup(t);
  const key = randomUUID();
  const first = await cashIn(100, {}, { person: "aarav", key });
  const retry = await cashIn(100, {}, { person: "aarav", key });
  assert.equal(retry.body.data.transaction.referenceCode, first.body.data.transaction.referenceCode);
  assert.equal(retry.body.data.wasIdempotentReplay, true);
  assert.equal(await count("cash_transactions"), 1);
  assert.equal(await count("audit_logs", "action = 'cash_in_created'"), 1);
  assert.equal(code(await cashIn(200, {}, { person: "aarav", key })), "duplicate_submission");
  assert.equal(code(await cashIn(200, {}, { person: "aarav", key: null })), "invalid_input");
});

test("F6 pharmacy batches need a reference, a no-overlap confirmation and a category that allows them", async (t) => {
  const { cashIn, batch, ids, ownerQuery } = await setup(t);
  const saved = await cashIn(500, { ...batch, salesCountInput: "4", customerName: "ignored" }, { person: "priya" });
  assert.deepEqual([saved.body.data.transaction.consolidatedReference, saved.body.data.transaction.salesCount, saved.body.data.transaction.customerName], ["ABC-1", 4, undefined]);
  for (const change of [
    { salesCountInput: "0" }, { salesCountInput: "1.1" }, { salesCountInput: "100001" }, { confirmNoOverlap: false }, { consolidatedReference: "  " },
    { consolidatedReference: "x".repeat(65) }, { departmentId: ids.wellness, categoryId: ids.yoga },
  ]) assert.equal(code(await cashIn(1, { ...batch, consolidatedReference: "NEW", ...change })), "invalid_input", JSON.stringify(change));
  assert.equal((await ownerQuery("select customer_name from cash_transactions"))[0].customer_name, null);
});

test("Q10 G a batch reference counts once per day and department", async (t) => {
  const { cashIn, batch, clock, ownerQuery, ids, balance } = await setup(t);
  const results = await Promise.all([cashIn(500, batch, { person: "priya" }), cashIn(500, { ...batch, categoryId: ids.op, consolidatedReference: " abc-1 " })]);
  assert.deepEqual(results.map(code).sort(), ["duplicate_reference", "ok"]);
  assert.equal(await balance(), 1050000);
  await ownerQuery("update categories set supports_consolidated = true where name = 'Food'");
  assert.equal(code(await cashIn(1, { ...batch, departmentId: ids.wellness, categoryId: ids.food })), "ok", "another department may use it");
  clock.set(new Date("2026-12-30T05:00:00Z"));
  assert.equal(code(await cashIn(1, { ...batch, openedBusinessDate: "2026-12-30" })), "ok", "so may the next day");
});

test("P2 staff can use only today, their own department and their own categories", async (t) => {
  const { cashIn, batch, ids, addDay, count, call } = await setup(t, { openingDate: DAY1 });
  await addDay(DAY1);
  const as = { person: "aarav" };
  assert.equal(code(await cashIn(1, batch, as)), "forbidden");
  assert.equal(code(await cashIn(1, { businessDate: DAY1, backdateReason: "Late" }, as)), "forbidden");
  assert.equal(code(await cashIn(1, { categoryId: ids.supplies, departmentId: ids.pharmacy }, { person: "priya" })), "forbidden");
  assert.equal(code(await cashIn(1, { categoryId: ids.ip }, as)), "forbidden");
  await call(updateStaffRoute, { method: "PATCH", params: { id: ids.aarav }, body: { name: "Aarav Menon", username: "staff01", departmentId: ids.wellness, categoryAssignments: [] } });
  assert.equal(code(await cashIn(1, {}, as)), "forbidden");
  assert.equal(await count("cash_transactions"), 0);
  for (const change of [{ departmentId: randomUUID() }, { categoryId: randomUUID() }, { departmentId: undefined }]) assert.equal(code(await cashIn(1, change)), "forbidden");
  assert.equal(code(await cashIn(1, { customerName: "  " })), "invalid_input");
  assert.equal(code(await cashIn(1, { customerName: "x".repeat(121) })), "invalid_input");
  assert.equal(code(await cashIn(1, { remarks: "x".repeat(301) })), "invalid_input");
});

test("G access removed while a save waits means nothing is saved", async (t) => {
  const { cashIn, ownerUrl, count, signInAs, call, ids } = await setup(t);
  await signInAs("aarav");
  for (const change of ["delete from user_category_permissions where user_id = 2", "update categories set is_active = false where name = 'Yoga'"]) {
    const counter = await holdCounter(ownerUrl);
    const pending = cashIn(1, {}, { person: "aarav" });
    await counter.waitForQueue();
    await counter.query(change);
    await counter.release();
    assert.equal(code(await pending), "forbidden");
  }
  assert.equal(await count("cash_transactions"), 0);
  assert.equal(code(await call(setCategoryActivationRoute, { method: "POST", params: { id: ids.yoga }, body: { active: true, confirmed: true } })), "ok");
});

test("the owner sees which days are open for entries", async (t) => {
  const { call, addDay, ids } = await setup(t, { openingDate: "2026-12-26" });
  await addDay("2026-12-26", "submitted");
  await addDay(DAY1);
  const { data } = (await call(entryOptionsRoute)).body;
  assert.deepEqual([data.today, data.dates], [TODAY, [TODAY, DAY2, DAY1]], "quiet days count as open, submitted ones don't");
  assert.deepEqual(data.departments.map((department) => department.id), [ids.wellness, ids.pharmacy]);
  assert.equal(data.categories.length, 5);
  assert.deepEqual((await call(entryOptionsRoute, { person: "aarav" })).body.data.dates, [TODAY], "staff only ever get today");
});

test("Backdate: the preview shows every later day, and saving moves their openings", async (t) => {
  const { cashIn, post, cashInBody, addDay, days, audits, ownerQuery, ids } = await setup(t, { openingDate: DAY1 });
  await addDay(DAY1);
  await addDay(DAY2);
  assert.equal(code(await cashIn(1000)), "ok");
  await ownerQuery("update daily_closings set status = 'submitted' where business_date = $1", [TODAY]);
  const before = await days();
  assert.deepEqual(before, { [DAY1]: [1000000, 1000000], [DAY2]: [1000000, 1000000], [TODAY]: [1000000, 1100000] });

  const draft = { businessDate: DAY1, backdateReason: " Late posting " };
  const preview = (await post(previewEntryRoute, { ...cashInBody(500, draft), type: "cash_in" })).body.data;
  assert.deepEqual(preview.rows, [
    { day: DAY1, status: "open", opening: 1000000, nextOpening: 1000000, before: 1000000, after: 1050000 },
    { day: DAY2, status: "open", opening: 1000000, nextOpening: 1050000, before: 1000000, after: 1050000 },
    { day: TODAY, status: "submitted", opening: 1000000, nextOpening: 1050000, before: 1100000, after: 1150000 },
  ]);
  assert.equal(preview.issue, "");
  assert.equal(code(await cashIn(500, draft)), "invalid_input", "the impact must be reviewed first");
  assert.equal(code(await cashIn(600, { ...draft, previewRevision: preview.revision })), "conflict", "another amount than reviewed");

  const key = randomUUID();
  const saved = await cashIn(500, { ...draft, previewRevision: preview.revision }, { key });
  assert.equal(saved.body.data.transaction.businessDate, DAY1);
  assert.deepEqual(await days(), { [DAY1]: [1000000, 1050000], [DAY2]: [1050000, 1050000], [TODAY]: [1050000, 1150000] });
  assert.equal((await ownerQuery("select backdate_reason from cash_transactions where business_date = $1", [DAY1]))[0].backdate_reason, "Late posting");
  const moved = await audits("opening_balance_reconciled");
  assert.deepEqual(moved.map((row) => [row.entity_label, row.before_values.openingPaise, row.after_values.openingPaise]), [[DAY2, 1000000, 1050000], [TODAY, 1000000, 1050000]]);
  assert.equal((await cashIn(500, { ...draft, previewRevision: "anything newer" }, { key })).body.data.wasIdempotentReplay, true, "a retry after a fresh review");
  assert.ok(ids);
});

test("Backdate: a change since the review, a frozen day and bad dates are refused", async (t) => {
  const { cashIn, post, cashInBody, addDay, ownerQuery, count, days } = await setup(t, { openingDate: DAY1 });
  await addDay(DAY1);
  const draft = { businessDate: DAY1, backdateReason: "Late" };
  const review = async () => (await post(previewEntryRoute, { ...cashInBody(500, draft), type: "cash_in" })).body;
  const stale = (await review()).data.revision;
  await cashIn(1);
  assert.equal(code(await cashIn(500, { ...draft, previewRevision: stale })), "conflict");
  const fresh = (await review()).data.revision;
  await ownerQuery("update daily_closings set status = 'submitted' where business_date = $1", [DAY1]);
  assert.equal(code(await cashIn(500, { ...draft, previewRevision: fresh })), "closed_day");
  assert.equal((await review()).error.code, "closed_day");
  for (const [change, expected] of [
    [{ businessDate: "2025-02-29", backdateReason: "x" }, "invalid_input"], [{ businessDate: "2026-12-30", backdateReason: "x" }, "invalid_input"],
    [{ businessDate: DAY2, backdateReason: " " }, "invalid_input"], [{ businessDate: "2026-12-20", backdateReason: "x", previewRevision: "x" }, "closed_day"],
    [{ openedBusinessDate: DAY2 }, "date_rollover"],
  ]) assert.equal(code(await cashIn(1, change)), expected, JSON.stringify(change));
  assert.equal(await count("cash_transactions"), 1);

  const quiet = { businessDate: DAY2, backdateReason: "Forgot" };
  const preview = (await post(previewEntryRoute, { ...cashInBody(500, quiet), type: "cash_in" })).body.data;
  assert.deepEqual(preview.rows.map((row) => [row.day, row.opening, row.after]), [[DAY2, 1000000, 1050000], [TODAY, 1000000, 1050100]]);
  assert.equal(code(await cashIn(500, { ...quiet, previewRevision: preview.revision })), "ok", "a quiet day can still get an entry");
  assert.deepEqual((await days())[TODAY], [1050000, 1050100]);
});

test("nothing can be added to a submitted or locked day", async (t) => {
  const { cashIn, addDay, ownerQuery } = await setup(t);
  await addDay(TODAY, "submitted");
  assert.equal(code(await cashIn(1)), "closed_day");
  await ownerQuery(`update daily_closings set status = 'locked', opening_paise = 1000000, expected_paise = 1000000, verified_count_paise = 1000000,
    adjustment_paise = 0, verified_by_user_id = 1, verified_by_name = 'M', verified_at = clock_timestamp()`);
  assert.equal(code(await cashIn(1)), "closed_day");
});

test("cash in route is only for people who are signed in", async (t) => {
  const { post, cashInBody } = await setup(t);
  assert.equal((await post(createCashInRoute, cashInBody(1), { person: null })).status, 401);
});
