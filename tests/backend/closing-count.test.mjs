import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { closingWorkspaceRoute, staffClosingRoute } from "@backend/routes/closing";
import { listNotificationsRoute } from "@backend/routes/notifications";
import { createClinic, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const YESTERDAY = "2026-12-28";
const setup = async (t, options) => {
  const clinic = await createClinic(t, options);
  return { ...clinic, ...entryHelpers(clinic), staffView: async (person = "aarav") => (await clinic.call(staffClosingRoute, { person })).body.data };
};

test("C1 a count needs a clear amount, a confirmation, and an explanation for any difference", async (t) => {
  const { countCash, closingOn } = await setup(t);
  for (const amount of ["", "-1", "NaN", "1.234"]) assert.equal(code(await countCash(amount)), "invalid_input", amount);
  assert.equal(code(await countCash(10000, { physicalCountConfirmed: false })), "invalid_input");
  assert.equal(code(await countCash(9900, { remarks: " " })), "invalid_input");
  assert.equal(code(await countCash(10000, { reviewedExpectedPaise: 999900 })), "conflict");
  assert.equal((await closingOn(TODAY)).lifecycle, "open");
  assert.equal(code(await countCash(10000, { remarks: undefined })), "ok", "no remarks needed when it matches");
});

test("E041 a staff count is saved with its numbers and tells the owner", async (t) => {
  const { cashIn, expense, countCash, closingOn, staffView, call, audits } = await setup(t);
  await cashIn(500);
  await expense(200);
  const saved = (await countCash(10250, { remarks: "₹50 short" }, { person: "aarav" })).body.data;
  assert.deepEqual([saved.lifecycle, saved.closing.actualCountedPaise, saved.closing.differencePaise, saved.closing.currentRevisionNumber], ["submitted", 1025000, -5000, 1]);
  const record = await closingOn(TODAY);
  assert.deepEqual([record.submittedByName, record.closing.expectedClosingPaise, record.closing.submissionRevisions[0].submittedByRole], ["Aarav Menon", 1030000, "staff"]);
  const [alert] = (await call(listNotificationsRoute)).body.data.notifications;
  assert.deepEqual([alert.type, alert.amountPaise, alert.businessDate], ["closing_submitted", 1025000, TODAY]);
  assert.match(alert.message, /Shortage ₹50\.00/);
  const view = await staffView("priya");
  assert.deepEqual([view.closingLifecycle, view.currentSubmission.submittedByName, view.submissionCount], ["submitted", "Aarav Menon", 1]);
  assert.equal((await audits("closing_submitted")).length, 1);
});

test("E042 a recount keeps the first count and adds a second", async (t) => {
  const { countCash, recount, closingOn, staffView, cashIn, expense, handover, ownerQuery, audits } = await setup(t);
  await countCash(9900, {}, { person: "aarav" });
  assert.equal(code(await recount(TODAY, { reason: " " })), "invalid_input");
  assert.equal(code(await recount(TODAY, { expectedRevisionNumber: 2 })), "conflict");
  assert.equal(code(await recount(TODAY, {}, { person: "aarav" })), "forbidden");
  assert.equal(code(await recount()), "ok");
  assert.equal(code(await recount()), "conflict");
  const view = await staffView();
  assert.deepEqual([view.closingLifecycle, view.recountRequest.reason, view.recountRequest.requestedByName], ["recount_required", "Count again", "Meera Nair"]);
  for (const action of [cashIn, expense, handover]) assert.equal(code(await action(1)), "closed_day", "the day stays frozen during a recount");
  assert.equal(code(await countCash(9950, {}, { person: "priya" })), "ok");
  const { closing, lifecycle } = await closingOn(TODAY);
  assert.equal(lifecycle, "submitted");
  assert.deepEqual(closing.submissionRevisions.map((row) => [row.revisionNumber, row.submittedByName, row.actualCountedPaise]), [[1, "Aarav Menon", 990000], [2, "Priya Pillai", 995000]]);
  assert.equal((await ownerQuery("select count(*) as n from notifications where notification_type = 'closing_submitted'"))[0].n, 2);
  for (const action of ["closing_submitted", "closing_recount_requested", "closing_resubmitted"]) assert.equal((await audits(action)).length, 1, action);
});

test("E043 two staff counting at once save one count; a retry saves no second", async (t) => {
  const { countCash, ownerQuery, signInAs } = await setup(t);
  await signInAs("aarav");
  await signInAs("priya");
  const key = randomUUID();
  const results = await Promise.all([countCash(10000, {}, { person: "aarav", key }), countCash(10000, {}, { person: "priya" })]);
  assert.deepEqual(results.map(code).sort(), ["conflict", "ok"]);
  assert.equal((await ownerQuery("select count(*) as n from closing_submissions"))[0].n, 1);
  if (code(results[0]) === "ok") assert.equal((await countCash(10000, { reviewedExpectedPaise: 1000000 }, { person: "aarav", key })).body.data.wasIdempotentReplay, true);
});

test("Q10 I a count and an entry at the same moment can't both happen unseen", async (t) => {
  const { countCash, expense, cashIn, balance, closingOn, signInAs } = await setup(t);
  await cashIn(100);
  await signInAs("aarav");
  await signInAs("admin");
  const [counted, spent] = await Promise.all([countCash(10100, { reviewedExpectedPaise: 1010000 }, { person: "aarav" }), expense(50)]);
  assert.equal([counted, spent].filter((result) => code(result) === "ok").length, 1);
  if (code(counted) === "ok") {
    assert.equal(code(spent), "closed_day");
    assert.equal(await balance(), 1010000);
  } else {
    assert.equal(code(counted), "conflict");
    assert.equal((await closingOn(TODAY)).lifecycle, "open");
  }
});

test("staff count today only; the owner may count any open day, even a quiet one", async (t) => {
  const { countCash, addDay, closingOn, call } = await setup(t, { openingDate: "2026-12-27" });
  await addDay(YESTERDAY);
  assert.equal(code(await countCash(10000, { day: YESTERDAY }, { person: "aarav" })), "forbidden");
  assert.equal(code(await countCash(10000, { day: YESTERDAY })), "ok");
  assert.equal((await closingOn(YESTERDAY)).closing.submissionRevisions[0].submittedByRole, "admin");
  assert.equal(code(await countCash(10000, { day: TODAY })), "ok", "nothing recorded today, still countable");
  assert.equal(code(await countCash(10000, { day: "2026-12-26", reviewedExpectedPaise: 1000000 })), "closed_day");
  assert.equal(code(await countCash(10000, { day: "2026-12-30", reviewedExpectedPaise: 1000000 })), "invalid_input");
  assert.equal(code(await countCash(10000, { openedBusinessDate: YESTERDAY })), "date_rollover");
  assert.equal((await call(closingWorkspaceRoute, { person: "aarav" })).status, 403);
});

test("an earlier day waiting for a recount is recounted by the owner, since staff only see today", async (t) => {
  const { addDay, countCash, recount, closingOn } = await setup(t, { openingDate: YESTERDAY });
  await addDay(YESTERDAY);
  await countCash(10000, { day: YESTERDAY });
  assert.equal(code(await recount(YESTERDAY)), "ok");
  assert.equal(code(await countCash(10000, { day: YESTERDAY }, { person: "aarav" })), "forbidden");
  assert.equal(code(await countCash(10000, { day: YESTERDAY })), "ok");
  const record = await closingOn(YESTERDAY);
  assert.deepEqual([record.lifecycle, record.closing.currentRevisionNumber], ["submitted", 2]);
});

test("a count goes stale when an earlier day changes, and is good again if it changes back", async (t) => {
  const { addDay, countCash, closingOn, post, cashInBody, cashIn, expense, staffView, ids } = await setup(t, { openingDate: YESTERDAY });
  const { previewEntryRoute } = await import("@backend/routes/entries");
  await addDay(YESTERDAY);
  await countCash(10000);
  const draft = { businessDate: YESTERDAY, backdateReason: "Late" };
  const review = async (body) => ({ ...draft, previewRevision: (await post(previewEntryRoute, { ...body, ...draft })).body.data.revision });
  await cashIn(300, await review({ ...cashInBody(300), type: "cash_in" }));
  const stale = await closingOn(TODAY);
  assert.deepEqual([stale.lifecycle, stale.closing.staleExpectedBalanceFlag, stale.closing.expectedClosingPaise], ["recount_required", true, 1030000]);
  assert.deepEqual([stale.closing.openingReconciliation.previousOpeningPaise, stale.closing.openingReconciliation.reconciledOpeningPaise, stale.closing.openingReconciliation.sourceClosingDate], [1000000, 1030000, YESTERDAY]);
  assert.match((await staffView()).recountRequest.reason, /Count the cash again/);
  await expense(300, await review({ type: "expense", departmentId: ids.wellness, categoryId: ids.yoga, amountInput: "300", openedBusinessDate: TODAY }));
  assert.equal((await closingOn(TODAY)).lifecycle, "submitted");
});
