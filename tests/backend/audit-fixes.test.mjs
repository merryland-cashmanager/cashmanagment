import assert from "node:assert/strict";
import test from "node:test";
import { changePasswordRoute, signInRoute } from "@backend/routes/auth";
import { closingWorkspaceRoute, staffClosingRoute } from "@backend/routes/closing";
import { entryOptionsRoute } from "@backend/routes/entries";
import { listNotificationsRoute } from "@backend/routes/notifications";
import { buildReportRoute } from "@backend/routes/reports";
import { revisionRoute } from "@backend/routes/revision";
import { setOpeningCashRoute } from "@backend/routes/setup";
import { transactionRoute } from "@backend/routes/transactions";
import { createClinic, PASSWORD, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const YESTERDAY = "2026-12-28";
const setup = async (t, options) => {
  const clinic = await createClinic(t, options);
  return { ...clinic, ...entryHelpers(clinic) };
};

test("asking for a recount reopens the day, so a typing mistake found by the count can be fixed", async (t) => {
  const { cashIn, countCash, recount, correct, closingOn, lock, balance } = await setup(t);
  const wrong = (await cashIn(50000, {}, { person: "aarav" })).body.data.transaction;
  await countCash(10500, {}, { person: "aarav" });
  assert.equal(code(await correct(wrong.id, { amountInput: "500" })), "closed_day");
  assert.equal(code(await recount()), "ok");
  const reopened = await closingOn(TODAY);
  assert.deepEqual([reopened.closing.status, reopened.lifecycle], ["open", "recount_required"]);
  assert.equal(code(await correct(wrong.id, { amountInput: "500" })), "ok");
  assert.equal(code(await cashIn(1)), "ok", "late entries are possible again");
  assert.equal(await balance(), 1050100);
  assert.equal(code(await countCash(10501)), "ok");
  assert.equal(code(await lock(10501)), "ok");
  assert.equal((await closingOn(TODAY)).closing.adjustmentPaise, 0);
});

test("a day can't be locked while a correction request for it is waiting", async (t) => {
  const { cashIn, countCash, requestCorrection, reject, lock, call } = await setup(t);
  const entry = (await cashIn(500, {}, { person: "aarav" })).body.data.transaction;
  const request = (await requestCorrection(entry.id, { amountInput: "50" })).body.data.request;
  assert.equal((await call(staffClosingRoute, { person: "aarav" })).body.data.pendingCorrectionCount, 1);
  await countCash(10500);
  assert.equal((await call(closingWorkspaceRoute)).body.data.pendingCorrectionCount, 1);
  const refused = await lock(10500);
  assert.equal(code(refused), "conflict");
  assert.match(refused.body.error.message, /correction request/);
  await reject(request.id);
  assert.equal(code(await lock(10500)), "ok");
});

test("entries on a locked day say they can't be corrected", async (t) => {
  const { cashIn, countCash, lock, call } = await setup(t);
  const { id } = (await cashIn(500)).body.data.transaction;
  const read = async () => (await call(transactionRoute, { params: { id } })).body.data;
  assert.equal((await read()).canAdminCorrect, true);
  await countCash(10500);
  await lock(10500);
  assert.equal((await read()).canAdminCorrect, false);
});

test("the owner isn't alerted about their own expenses and counts", async (t) => {
  const { expense, countCash, call, balance } = await setup(t);
  const alerts = async () => (await call(listNotificationsRoute)).body.data.notifications.map((item) => item.type);
  await expense(10);
  await countCash((await balance()) / 100);
  assert.deepEqual(await alerts(), []);
});

test("the owner is still alerted about staff expenses and counts", async (t) => {
  const { expense, countCash, call } = await setup(t);
  await expense(10, {}, { person: "aarav" });
  await countCash(9990, {}, { person: "aarav" });
  const { notifications } = (await call(listNotificationsRoute)).body.data;
  assert.deepEqual(notifications.map((item) => item.type).sort(), ["closing_submitted", "expense_recorded"]);
});

test("one form: each person gets the days and categories they may use", async (t) => {
  const { call, countCash, cashIn, ids } = await setup(t, { openingDate: YESTERDAY });
  const options = async (person) => (await call(entryOptionsRoute, { person })).body.data;
  const owner = await options("admin");
  assert.deepEqual([owner.dates, owner.todayStatus, owner.departments.length, owner.balancePaise], [[TODAY, YESTERDAY], "open", 2, 1000000]);
  const aarav = await options("aarav");
  assert.deepEqual([aarav.dates, aarav.departments.map((item) => item.id)], [[TODAY], [ids.wellness]]);
  assert.deepEqual(aarav.categories.map((item) => item.name), ["Yoga", "Food"]);
  const priya = await options("priya");
  assert.deepEqual(priya.categories.map((item) => [item.name, item.allowedTransactionTypes]), [["IP", ["cash_in"]], ["OP", ["cash_in"]], ["Medicines & Stock", ["expense"]]]);
  await cashIn(5);
  await countCash(10005);
  assert.deepEqual([(await options("aarav")).dates, (await options("aarav")).todayStatus], [[], "submitted"]);
  assert.deepEqual((await options("admin")).dates, [YESTERDAY]);
});

test("the staff report includes the owner's own entries, so it adds up to the total", async (t) => {
  const { cashIn, call } = await setup(t);
  await cashIn(500, {}, { person: "aarav" });
  await cashIn(200);
  const body = {
    reportType: "breakdown", dateRange: { preset: "today" }, detailLevel: "summary_only", selectedSections: ["global_financial_summary", "staff_breakdown"],
    filters: { departmentId: "all", categoryId: "all", actorUserId: "all", transactionType: "all" },
  };
  const { report } = (await call(buildReportRoute, { method: "POST", body })).body.data;
  const total = report.staffSummaries.reduce((sum, row) => sum + row.cashInTotalPaise, 0);
  assert.equal(total, 70000);
  assert.ok(report.staffSummaries.some((row) => row.staffName === "Meera Nair"));
});

test("a report that starts before the books opened begins with the opening cash", async (t) => {
  const { cashIn, call } = await setup(t);
  await cashIn(500);
  const body = {
    reportType: "complete_financial", dateRange: { preset: "last_7_days" }, detailLevel: "summary_only", selectedSections: ["global_financial_summary"],
    filters: { departmentId: "all", categoryId: "all", actorUserId: "all", transactionType: "all" },
  };
  const { globalSummary } = (await call(buildReportRoute, { method: "POST", body })).body.data.report;
  assert.deepEqual([globalSummary.periodOpeningBalancePaise, globalSummary.periodEndingBalancePaise], [1000000, 1050000]);
});

test("people can change their own password, which signs them out everywhere", async (t) => {
  const { call, signInAs, audits, clock } = await setup(t);
  const token = await signInAs("aarav");
  const other = await signInAs("aarav");
  const change = (body, as = token) => call(changePasswordRoute, { token: as, method: "POST", body });
  const next = "a brand new password";
  assert.equal(code(await change({ currentPassword: "wrong", newPassword: next, confirmPassword: next })), "invalid_input");
  assert.equal(code(await change({ currentPassword: PASSWORD, newPassword: "short", confirmPassword: "short" })), "invalid_input");
  assert.equal(code(await change({ currentPassword: PASSWORD, newPassword: next, confirmPassword: "different one" })), "invalid_input");
  assert.equal(code(await change({ currentPassword: PASSWORD, newPassword: PASSWORD, confirmPassword: PASSWORD })), "invalid_input");
  const done = await change({ currentPassword: PASSWORD, newPassword: next, confirmPassword: next });
  assert.equal(code(done), "ok");
  assert.match(done.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal(code(await call(revisionRoute, { token: other })), "unauthenticated");
  assert.equal((await audits("own_password_changed")).length, 1);
  clock.advance(60_000);
  const signIn = (password) => call(signInRoute, { person: null, method: "POST", body: { username: "staff01", password } });
  assert.equal(code(await signIn(PASSWORD)), "unauthenticated");
  assert.equal(code(await signIn(next)), "ok");
});

test("guessing the current password is slowed down like a sign-in", async (t) => {
  const { call, signInAs } = await setup(t);
  const token = await signInAs("aarav");
  const guess = () => call(changePasswordRoute, { token, method: "POST", body: { currentPassword: "nope", newPassword: "long enough 1", confirmPassword: "long enough 1" } });
  for (let i = 0; i < 3; i++) assert.equal(code(await guess()), "invalid_input");
  assert.equal(code(await guess()), "too_many_requests");
});

test("the owner sets the opening cash once, from the screen", async (t) => {
  const { call, ownerQuery, audits, count } = await setup(t);
  const body = { openingDate: TODAY, amountInput: "15,000", confirmed: true };
  const set = (changes = {}, person = "admin") => call(setOpeningCashRoute, { person, method: "POST", body: { ...body, ...changes } });
  assert.equal(code(await set()), "conflict", "already set");
  await ownerQuery("delete from cash_counter");
  await ownerQuery("delete from document_sequences");
  assert.equal(code(await call(revisionRoute)), "setup_required");
  assert.equal(code(await set({}, "aarav")), "forbidden");
  assert.equal(code(await set({ openingDate: "2026-12-30" })), "invalid_input");
  assert.equal(code(await set({ amountInput: "-1" })), "invalid_input");
  assert.equal(code(await set({ confirmed: false })), "invalid_input");
  const both = await Promise.all([set(), set()]);
  assert.deepEqual(both.map(code).sort(), ["conflict", "ok"]);
  assert.equal((await call(closingWorkspaceRoute)).body.data.selectedRecord.counterSnapshot.sharedCashBalancePaise, 1500000);
  assert.equal((await audits("opening_cash_set")).length, 1);
  assert.equal(await count("document_sequences"), 8);
  assert.equal(await count("departments"), 2, "existing departments are left alone");
});
