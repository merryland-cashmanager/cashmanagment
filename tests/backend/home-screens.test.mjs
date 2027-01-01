import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { adminDashboardRoute, adminTodayRoute } from "@backend/routes/admin-screens";
import { staffDashboardRoute, staffTodayRoute } from "@backend/routes/staff-screens";
import { transactionRoute } from "@backend/routes/transactions";
import { updateStaffRoute } from "@backend/routes/staff";
import { createClinic, TODAY } from "./helpers/clinic.mjs";
import { entryHelpers } from "./helpers/entries.mjs";

const YESTERDAY = "2026-12-28";

async function setup(t, options) {
  const clinic = await createClinic(t, options);
  const get = async (route, person, extra) => (await clinic.call(route, { person, ...extra })).body;
  return { ...clinic, ...entryHelpers(clinic), get };
}

test("F12 one busy day adds up the same on every screen", async (t) => {
  const { cashIn, expense, handover, batch, ids, get, balance } = await setup(t);
  await cashIn(8500, {}, { person: "aarav" });
  await cashIn(3200, { departmentId: ids.pharmacy, categoryId: ids.op }, { person: "priya" });
  await cashIn(6800, { ...batch, salesCountInput: "4" }, { person: "priya" });
  await cashIn(1000);
  await expense(1250, {}, { person: "aarav" });
  await expense(750, { departmentId: ids.pharmacy, categoryId: ids.supplies }, { person: "priya" });
  await expense(500);
  await handover(8000);
  await handover(5000);
  assert.equal(await balance(), 1400000);

  const { data } = await get(adminDashboardRoute, "admin");
  assert.deepEqual(data.sharedCounter, {
    businessDate: TODAY, openingBalancePaise: 1000000, totalCashInPaise: 1950000, totalExpensesPaise: 250000, totalHandoversPaise: 1300000,
    totalSignedAdjustmentsPaise: 0, sharedCashBalancePaise: 1400000, lastUpdatedAt: data.sharedCounter.lastUpdatedAt, isProvisionalOpening: false,
  });
  assert.deepEqual(data.departmentSummaries.map((row) => [row.departmentCode, row.cashInTotalPaise, row.expenseTotalPaise, row.cashInCount]), [["wellness", 950000, 175000, 2], ["pharmacy", 1000000, 75000, 2]]);
  assert.deepEqual(data.staffSummaries.map((row) => [row.name, row.cashInTotalPaise, row.expenseCount]), [["Aarav Menon", 850000, 1], ["Priya Pillai", 1000000, 1]]);
  const ip = data.categorySummaries.find((row) => row.categoryId === ids.ip);
  assert.deepEqual([ip.cashInTotalPaise, ip.cashInCount, ip.consolidatedSalesCount], [680000, 1, 4]);
  assert.deepEqual([data.allTodayTransactionsCount, data.unreadNotificationCount, data.adminUser.displayLabel], [9, 3, "Owner / Admin"]);
  assert.ok(data.recentTransactions.length < 9);

  const today = (await get(adminTodayRoute, "admin")).data;
  assert.equal(today.transactions.length, 9);
  assert.equal(today.transactions[0].type, "handover", "newest first");
  assert.deepEqual(today.staffMembers.map((person) => person.name), ["Aarav Menon", "Priya Pillai"]);

  const staff = (await get(staffDashboardRoute, "aarav")).data;
  assert.equal(staff.sharedCounter.sharedCashBalancePaise, 1400000);
  assert.deepEqual(staff.personalSummary, { businessDate: TODAY, cashInTotalPaise: 850000, expenseTotalPaise: 125000, transactionCount: 2, cashInCount: 1, expenseCount: 1 });
  assert.deepEqual(staff.assignedCategories.map((category) => category.name), ["Yoga", "Food"]);
  assert.equal(staff.department.id, ids.wellness);
});

test("a new day with nothing recorded shows yesterday's cash", async (t) => {
  const { cashIn, clock, get } = await setup(t);
  await cashIn(500);
  clock.set(new Date("2026-12-30T04:00:00Z"));
  const { data } = await get(staffDashboardRoute, "aarav");
  assert.deepEqual([data.sharedCounter.businessDate, data.sharedCounter.openingBalancePaise, data.sharedCounter.sharedCashBalancePaise], ["2026-12-30", 1050000, 1050000]);
  assert.equal(data.sharedCounter.isProvisionalOpening, true);
  assert.deepEqual(data.operationalStatus.safeAlerts.map((alert) => alert.title), ["Provisional opening balance", "Daily closing pending"]);
  const owner = (await get(adminDashboardRoute, "admin")).data.operationalStatus;
  assert.deepEqual([owner.outstandingClosingCount, owner.outstandingClosingDates, owner.previousDayExpectedPaise], [1, [TODAY], 1050000]);
});

test("the weekly chart covers seven days and marks days without records", async (t) => {
  const { cashIn, addDay, get, ownerQuery } = await setup(t, { openingDate: "2026-12-01" });
  await cashIn(500);
  for (const day of ["2026-12-20", "2026-12-25"]) {
    await addDay(day);
    await ownerQuery(`insert into cash_transactions (public_id, reference_code, business_date, transaction_type, amount_paise, actor_user_id, recorded_by_user_id, actor_name,
      department_id, department_name, category_id, category_name, collection_mode, customer_name) values (gen_random_uuid(), $1::text, $1::date, 'cash_in', 700, 1, 1, 'M', 1, 'W', 1, 'Y', 'individual', 'G')`, [day]);
  }
  const { weeklyFlow } = (await get(adminDashboardRoute, "admin")).data;
  assert.deepEqual(weeklyFlow.map((day) => [day.businessDate, day.cashInPaise, day.hasRecords]), [
    ["2026-12-23", 0, false], ["2026-12-24", 0, false], ["2026-12-25", 700, true], ["2026-12-26", 0, false], ["2026-12-27", 0, false], ["2026-12-28", 0, false], ["2026-12-29", 50000, true],
  ]);
});

test("C staff see only their own entries, today, in categories they still have", async (t) => {
  const { cashIn, expense, batch, ids, get, call, clock, signInAs } = await setup(t);
  const own = (await cashIn(100, {}, { person: "aarav" })).body.data.transaction;
  const others = (await cashIn(200, batch, { person: "priya" })).body.data.transaction;
  const food = (await expense(50, { categoryId: ids.food }, { person: "aarav" })).body.data.transaction;
  const detail = (person, id) => call(transactionRoute, { person, params: { id } });

  assert.deepEqual((await get(staffTodayRoute, "aarav")).data.transactions.map((row) => row.id), [food.id, own.id]);
  assert.equal((await detail("aarav", own.id)).body.data.customerName, "Guest");
  const hidden = await detail("aarav", others.id);
  const madeUp = await detail("aarav", randomUUID());
  assert.deepEqual([hidden.status, hidden.body], [404, madeUp.body], "someone else's entry looks like one that doesn't exist");
  assert.equal((await detail("admin", others.id)).body.data.actorName, "Priya Pillai");
  assert.equal((await detail("admin", randomUUID())).status, 404);

  await call(updateStaffRoute, { method: "PATCH", params: { id: ids.aarav }, body: { name: "Aarav Menon", username: "staff01", departmentId: ids.wellness, categoryAssignments: [{ categoryId: ids.yoga, canCashIn: true, canExpense: true }] } });
  assert.deepEqual((await get(staffTodayRoute, "aarav")).data.transactions.map((row) => row.id), [own.id]);
  assert.equal((await detail("aarav", food.id)).status, 404);
  clock.set(new Date("2026-12-29T19:00:00Z"));
  await signInAs("aarav");
  assert.equal((await detail("aarav", own.id)).status, 404, "not after midnight");
});

test("staff and owner screens stay separate", async (t) => {
  const { call } = await setup(t);
  for (const route of [adminDashboardRoute, adminTodayRoute]) assert.equal((await call(route, { person: "aarav" })).status, 403);
  for (const route of [staffDashboardRoute, staffTodayRoute]) assert.equal((await call(route)).status, 403);
});

test("a save during a dashboard read never gives a total that disagrees with its list", async (t) => {
  const { cashIn, get, signInAs } = await setup(t);
  await signInAs("admin");
  await signInAs("aarav");
  const saving = (async () => { for (let i = 0; i < 25; i++) await cashIn(10, {}, { person: "aarav" }); })();
  let reads = 0;
  for (let done = false; !done; reads++) {
    const { data } = await get(adminTodayRoute, "admin");
    assert.equal(data.transactions.reduce((sum, row) => sum + row.amountPaise, 0), data.sharedCounter.totalCashInPaise);
    done = data.transactions.length === 25;
  }
  await saving;
  assert.ok(reads > 1);
});

test("an earlier entry shows its own day and reason to the owner", async (t) => {
  const { addDay, post, cashInBody, cashIn, get, call } = await setup(t, { openingDate: YESTERDAY });
  await addDay(YESTERDAY);
  const { previewEntryRoute } = await import("@backend/routes/entries");
  const draft = { businessDate: YESTERDAY, backdateReason: "Late posting" };
  const { revision } = (await post(previewEntryRoute, { ...cashInBody(500, draft), type: "cash_in" })).body.data;
  const saved = (await cashIn(500, { ...draft, previewRevision: revision })).body.data.transaction;
  const row = (await call(transactionRoute, { params: { id: saved.id } })).body.data;
  assert.deepEqual([row.businessDate, row.backdateReason, row.canAdminCorrect, row.effectiveStatus], [YESTERDAY, "Late posting", true, "effective"]);
  assert.equal((await get(adminTodayRoute, "admin")).data.sharedCounter.sharedCashBalancePaise, 1050000);
});
