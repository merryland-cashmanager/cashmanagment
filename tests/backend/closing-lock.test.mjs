import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { lockClosingRoute, staffClosingRoute } from "@backend/routes/closing";
import { createClinic, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const FRIDAY = "2026-12-27";
const SATURDAY = "2026-12-28";
const setup = async (t, options) => {
  const clinic = await createClinic(t, options);
  return { ...clinic, ...entryHelpers(clinic) };
};

for (const [name, expected, counted, adjustment] of [
  ["exact", 14000, 14000, null], ["short", 14000, 13800, -20000], ["over", 14000, 14300, 30000], ["empty counter", 0, 0, null], ["all missing", 500, 0, -50000],
]) {
  test(`E037–E040 locking a day: ${name}`, async (t) => {
    const { countCash, lockBody, post, ownerQuery, clock, call, audits, closingOn, signInAs } = await setup(t, { openingPaise: expected * 100 });
    await countCash(counted, {}, { person: "aarav" });
    const { id, body } = await lockBody(counted, { verifiedDiffersReason: undefined, ...(adjustment ? {} : { adjustmentReason: undefined }) });
    assert.equal(code(await post(lockClosingRoute, body, { params: { id }, person: "aarav" })), "forbidden");
    const key = randomUUID();
    const { data } = (await post(lockClosingRoute, body, { params: { id }, key })).body;
    assert.deepEqual([data.closing.status, data.closing.finalClosingBalancePaise, data.closing.adjustmentPaise], ["locked", counted * 100, adjustment ?? 0]);
    assert.equal(data.adjustmentTransaction?.amountPaise ?? null, adjustment);
    assert.equal(data.sharedCounter.sharedCashBalancePaise, counted * 100);
    assert.equal((await post(lockClosingRoute, body, { params: { id }, key })).body.data.wasIdempotentReplay, true);
    assert.equal((await ownerQuery("select count(*) as n from cash_transactions"))[0].n, adjustment ? 1 : 0);
    assert.equal(code(await post(lockClosingRoute, body, { params: { id } })), "conflict");
    assert.equal((await audits("closing_verified_locked")).length, 1);
    assert.equal((await audits("closing_adjustment_created")).length, adjustment ? 1 : 0);
    const record = await closingOn(TODAY);
    assert.deepEqual([record.lifecycle, record.verifiedByName, record.nextCarryForwardPreviewPaise], ["locked", "Meera Nair", counted * 100]);
    clock.set(new Date("2026-12-30T04:00:00Z"));
    await signInAs("aarav");
    const next = (await call(staffClosingRoute, { person: "aarav" })).body.data;
    assert.deepEqual([next.sharedCounter.openingBalancePaise, next.sharedCounter.isProvisionalOpening], [counted * 100, false]);
  });
}

test("E048 the owner's own count needs a reason, and both reasons are kept from staff", async (t) => {
  const { countCash, lock, closingOn, call, recount } = await setup(t, { openingPaise: 1400000 });
  await countCash(13800, {}, { person: "aarav" });
  assert.equal(code(await lock(13900, { verifiedDiffersReason: " " })), "invalid_input");
  assert.equal(code(await lock(13900, { adjustmentReason: undefined })), "invalid_input");
  assert.equal(code(await lock(13900, { physicalCashVerified: false })), "invalid_input");
  assert.equal(code(await lock(13900, { reviewedExpectedPaise: 1 })), "conflict");
  assert.equal(code(await lock(13900, { reviewedRevisionNumber: 2 })), "conflict");
  assert.equal(code(await lock(13900, { verifiedDiffersReason: "Found a note", adjustmentReason: "Change given wrongly" })), "ok");
  const { closing } = await closingOn(TODAY);
  assert.deepEqual([closing.actualCountedPaise, closing.verifiedCountPaise, closing.adjustmentPaise], [1380000, 1390000, -10000]);
  assert.deepEqual([closing.verifiedCountOverrideReason, closing.adjustmentReason, closing.adjustmentReferenceCode], ["Found a note", "Change given wrongly", "CT-ADJ-001"]);
  const staff = await call(staffClosingRoute, { person: "aarav" });
  assert.equal(staff.body.data.finalSummary.finalClosingBalancePaise, 1390000);
  assert.doesNotMatch(JSON.stringify(staff.body), /Found a note|Change given wrongly/);
  assert.equal(code(await recount()), "conflict");
  assert.equal(code(await countCash(13900)), "closed_day");
});

test("only a counted day can be locked, and not while a recount is asked", async (t) => {
  const { cashIn, countCash, recount, lock } = await setup(t);
  await cashIn(1);
  assert.equal(code(await lock(10001)), "conflict");
  await countCash(10001);
  await recount();
  assert.equal(code(await lock(10001)), "conflict");
  await countCash(10001);
  assert.equal(code(await lock(10001)), "ok");
});

test("E044–E047 a long weekend is locked oldest first, each opening from the count before", async (t) => {
  const { addDay, cashIn, countCash, lock, closingOn, days, audits, ownerQuery } = await setup(t, { openingDate: FRIDAY });
  await addDay(FRIDAY);
  await addDay(SATURDAY);
  await cashIn(1000);
  await countCash(11000);
  const early = await lock(11000);
  assert.equal(early.body.error.code, "conflict");
  assert.match(early.body.error.message, /27 Dec 2026/);
  assert.deepEqual((await closingOn(TODAY)).blockingEarlierDates, [FRIDAY, SATURDAY]);

  await countCash(9900, { day: FRIDAY });
  const friday = (await lock(9900, { day: FRIDAY })).body.data;
  assert.deepEqual(friday.affectedCarryForwardDates, [SATURDAY, TODAY]);
  assert.deepEqual(await days(), { [SATURDAY]: [990000, 990000], [TODAY]: [990000, 1090000] });
  assert.equal((await closingOn(TODAY)).lifecycle, "recount_required", "today's count was made against the old opening");
  await countCash(9900, { day: SATURDAY });
  await lock(9900, { day: SATURDAY });
  assert.equal(code(await lock(10900)), "conflict");
  await countCash(10900);
  assert.equal(code(await lock(10900)), "ok");
  assert.equal((await audits("opening_balance_reconciled")).length, 2);
  const locked = await ownerQuery("select opening_paise, verified_count_paise from daily_closings order by business_date");
  assert.deepEqual(locked.map((row) => [row.opening_paise, row.verified_count_paise]), [[1000000, 990000], [990000, 990000], [990000, 1090000]]);
});

test("E055 a shortage that would leave a later day below zero can't be locked", async (t) => {
  const { addDay, handover, countCash, lock, days, ownerQuery } = await setup(t, { openingDate: SATURDAY });
  await addDay(SATURDAY);
  await handover(9500);
  await countCash(9000, { day: SATURDAY });
  const before = await days();
  assert.equal(code(await lock(9000, { day: SATURDAY })), "insufficient_balance");
  assert.deepEqual(await days(), before);
  assert.equal((await ownerQuery("select status from daily_closings order by business_date"))[0].status, "submitted");
});

test("Q10 locking and asking for a recount at once: only one happens", async (t) => {
  const { countCash, lockBody, post, recount } = await setup(t);
  await countCash(10000);
  const { id, body } = await lockBody(10000);
  const results = await Promise.all([post(lockClosingRoute, body, { params: { id } }), recount()]);
  assert.equal(results.filter((result) => code(result) === "ok").length, 1);
});
