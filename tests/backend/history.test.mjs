import assert from "node:assert/strict";
import test from "node:test";
import { historyAuditRoute, historyClosingsRoute, historyTransactionsRoute } from "@backend/routes/history";
import { updateStaffRoute } from "@backend/routes/staff";
import { createClinic, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const YESTERDAY = "2026-12-28";

async function setup(t, options) {
  const clinic = await createClinic(t, options);
  const helpers = entryHelpers(clinic);
  const list = async (route, body = {}, person = "admin") => clinic.call(route, { method: "POST", person, body });
  const transactions = async (filters) => (await list(historyTransactionsRoute, filters)).body.data;
  const audit = async (filters) => (await list(historyAuditRoute, filters)).body.data;
  const closings = async (query = "") => (await clinic.call(historyClosingsRoute, { path: `/api/history/closings${query}` })).body.data;
  return { ...clinic, ...helpers, list, transactions, audit, closings };
}

async function busyDay(clinic) {
  const { cashIn, expense, handover, ids } = clinic;
  await cashIn(100, { customerName: "Anil 100%" }, { person: "aarav" });
  await cashIn(200, { customerName: "Under_score" }, { person: "aarav" });
  await cashIn(300, { departmentId: ids.pharmacy, categoryId: ids.op }, { person: "priya" });
  await expense(50, {}, { person: "aarav" });
  await handover(400);
}

test("totals cover every matched entry, not only the page", async (t) => {
  const clinic = await setup(t);
  for (let i = 0; i < 7; i++) await clinic.cashIn(100);
  const data = await clinic.transactions({ pageSize: 5 });
  assert.deepEqual([data.transactions.length, data.totalMatchedCount, data.totalPages, data.page], [5, 7, 2, 1]);
  assert.equal(data.effectiveSummary.effectiveCashInPaise, 70000);
  assert.equal(data.effectiveSummary.rawAuditCount, 7);
  assert.equal(data.liveSharedCounter.sharedCashBalancePaise, 1070000);
  assert.deepEqual([data.resolvedFromDate, data.resolvedToDate], ["2026-12-23", TODAY]);
  const last = await clinic.transactions({ pageSize: 5, page: 99 });
  assert.deepEqual([last.page, last.transactions.length], [2, 2]);
  assert.equal((await clinic.transactions({ pageSize: 1000 })).pageSize, 50);
  assert.equal((await clinic.transactions({ pageSize: 1 })).pageSize, 5);
});

test("pages never repeat a row when times are equal", async (t) => {
  const clinic = await setup(t);
  for (let i = 0; i < 12; i++) await clinic.cashIn(100 + i);
  const pages = await Promise.all([1, 2, 3].map((page) => clinic.transactions({ pageSize: 5, page })));
  const ids = pages.flatMap((page) => page.transactions.map((row) => row.id));
  assert.deepEqual([ids.length, new Set(ids).size], [12, 12]);
});

test("filters by type, department, category and person, and searches text literally", async (t) => {
  const clinic = await setup(t);
  await busyDay(clinic);
  const { transactions, ids } = clinic;
  const count = async (filters) => (await transactions(filters)).totalMatchedCount;
  assert.equal(await count({}), 5);
  assert.equal(await count({ typeFilter: "expense" }), 1);
  assert.equal(await count({ departmentId: ids.pharmacy }), 1);
  assert.equal(await count({ categoryId: ids.yoga }), 3);
  assert.equal(await count({ actorUserId: ids.aarav }), 3);
  assert.equal(await count({ searchQuery: "anil" }), 1);
  assert.equal(await count({ searchQuery: "%" }), 1, "% is a plain character");
  assert.equal(await count({ searchQuery: "_" }), 1, "_ is a plain character");
  assert.equal(await count({ searchQuery: "cash handover" }), 1);
  assert.equal(await count({ searchQuery: "CT-EX-101" }), 1);
  assert.equal(await count({ datePreset: "yesterday" }), 0);
  assert.equal(await count({ datePreset: "custom", fromDate: TODAY, toDate: TODAY }), 5);
});

test("a handover from a staff member shows under that person", async (t) => {
  const { cashIn, handover, ids, transactions } = await setup(t);
  await cashIn(500, {}, { person: "aarav" });
  await handover(200, { sourceKey: `staff:${ids.aarav}` });
  assert.equal((await transactions({ actorUserId: ids.aarav })).totalMatchedCount, 2);
});

test("E052 E053 E056 E062 corrections and renames keep the original names", async (t) => {
  const clinic = await setup(t);
  const { cashIn, correct, ids, transactions, post } = clinic;
  const saved = (await cashIn(200, {}, { person: "aarav" })).body.data;
  assert.equal(code(await post(updateStaffRoute, { name: "Changed Name", username: "staff01", departmentId: ids.pharmacy, categoryAssignments: [], confirmDepartmentChange: true }, { method: "PATCH", params: { id: ids.aarav } })), "ok");
  await correct(saved.transaction.id, { amountInput: "125" });
  const data = await transactions({ actorUserId: ids.aarav, categoryId: ids.yoga });
  assert.deepEqual([data.effectiveSummary.effectiveCashInPaise, data.effectiveSummary.rawAuditCount, data.effectiveSummary.correctionLinkedCount], [12500, 3, 3]);
  assert.ok(data.transactions.every((row) => row.actorName === "Aarav Menon" && row.categoryName === "Yoga" && row.departmentId === ids.wellness));
  assert.ok(data.staffMembers.some((person) => person.id === ids.aarav));
  const status = async (correctionStatus) => (await transactions({ correctionStatus })).totalMatchedCount;
  assert.deepEqual(
    [await status("effective"), await status("superseded"), await status("reversed"), await status("corrected"), await status("pending_request")],
    [1, 1, 1, 2, 0],
  );
  assert.equal((await transactions({ typeFilter: "correction_related" })).totalMatchedCount, 3);
});

test("closing history lists every day, newest first, with locked numbers", async (t) => {
  const clinic = await setup(t, { openingDate: YESTERDAY });
  const { cashIn, countCash, lock, closings, clock } = clinic;
  clock.set(new Date(`${YESTERDAY}T10:00:00+05:30`));
  await cashIn(500, { openedBusinessDate: YESTERDAY });
  clock.set(new Date(`${TODAY}T10:00:00+05:30`));
  assert.equal(code(await countCash(10490, { day: YESTERDAY })), "ok");
  assert.equal(code(await lock(10490, { day: YESTERDAY })), "ok");
  await cashIn(100);
  const { records, currentBusinessDate } = await closings();
  assert.equal(currentBusinessDate, TODAY);
  assert.deepEqual(records.map((row) => row.closing.businessDate), [TODAY, YESTERDAY]);
  const [today, yesterday] = records;
  assert.deepEqual([today.closing.openingBalancePaise, today.closing.expectedClosingPaise, today.lifecycle], [1049000, 1059000, "open"]);
  assert.deepEqual(
    [yesterday.lifecycle, yesterday.closing.verifiedCountPaise, yesterday.closing.adjustmentPaise, yesterday.linkedAdjustment.amountPaise, yesterday.nextCarryForwardDate],
    ["locked", 1049000, -1000, -1000, TODAY],
  );
});

test("closing history comes in pages that join up", async (t) => {
  const days = Array.from({ length: 11 }, (_, index) => `2026-12-${18 + index}`);
  const clinic = await setup(t, { openingDate: days[0] });
  const { cashIn, countCash, lock, closings, clock } = clinic;
  let balance = 10000;
  for (const day of days) {
    clock.set(new Date(`${day}T10:00:00+05:30`));
    await clinic.signInAs("admin");
    balance += 100;
    assert.equal(code(await cashIn(100, { openedBusinessDate: day })), "ok");
    assert.equal(code(await countCash(balance, { day, openedBusinessDate: day })), "ok");
    assert.equal(code(await lock(balance, { day })), "ok");
  }
  clock.set(new Date(`${TODAY}T10:00:00+05:30`));

  const pages = [];
  for (const page of [1, 2, 3]) pages.push(await closings(`?page=${page}&pageSize=5`));
  assert.deepEqual(pages.map((page) => [page.page, page.totalPages, page.totalMatchedCount, page.records.length]), [[1, 3, 12, 5], [2, 3, 12, 5], [3, 3, 12, 2]]);
  const records = pages.flatMap((page) => page.records);
  assert.deepEqual(records.map((row) => row.closing.businessDate), [TODAY, ...days.toReversed()]);
  // The first day of a page still knows the day after it, which is on the page before.
  assert.deepEqual(records.slice(1).map((row) => row.nextCarryForwardDate), records.slice(0, -1).map((row) => row.closing.businessDate));
  assert.deepEqual(records.slice(1).map((row) => row.closing.finalClosingBalancePaise), days.map((_, index) => 1000000 + (index + 1) * 10000).toReversed());

  const last = await closings("?page=99&pageSize=5");
  assert.deepEqual([last.page, last.records.length], [3, 2]);
  const plain = await closings("?page=abc");
  assert.deepEqual([plain.page, plain.pageSize, plain.records.length], [1, 15, 12]);
});

test("the audit trail is searchable and paged", async (t) => {
  const clinic = await setup(t);
  await busyDay(clinic);
  const { audit, ids } = clinic;
  const all = await audit({ pageSize: 5 });
  assert.ok(all.totalMatchedCount >= 5);
  assert.equal(all.events.length, 5);
  const cash = await audit({ eventType: "cash_in_created" });
  assert.equal(cash.totalMatchedCount, 3);
  const [event] = cash.events;
  assert.deepEqual([event.action, event.entityReferenceCode, event.actorName, event.actorRole], ["Cash In Recorded", "CT-IN-103", "Priya Pillai", "staff"]);
  assert.match(event.summary, /CT-IN-103/);
  assert.equal((await audit({ actorUserId: ids.priya, eventType: "cash_in_created" })).totalMatchedCount, 1);
  assert.equal((await audit({ searchQuery: "CT-EX-101" })).totalMatchedCount, 1);
  assert.equal((await audit({ searchQuery: "handover recorded" })).totalMatchedCount, 1);
  assert.ok(all.actors.some((actor) => actor.id === ids.admin && actor.role === "admin"));
});

test("only the owner reads history, and a bad date range is refused", async (t) => {
  const { list, call } = await setup(t);
  for (const route of [historyTransactionsRoute, historyAuditRoute]) {
    assert.equal(code(await list(route, {}, "aarav")), "forbidden");
    assert.equal(code(await list(route, { datePreset: "custom", fromDate: TODAY, toDate: YESTERDAY })), "invalid_input");
  }
  assert.equal(code(await call(historyClosingsRoute, { person: "aarav" })), "forbidden");
});
