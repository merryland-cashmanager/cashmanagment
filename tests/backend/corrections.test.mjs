import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { commitCorrectionRoute } from "@backend/routes/corrections";
import { listNotificationsRoute } from "@backend/routes/notifications";
import { transactionRoute } from "@backend/routes/transactions";
import { uploadReceiptRoute } from "@backend/routes/receipts";
import { createClinic, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers, holdCounter } from "./helpers/entries.mjs";

const YESTERDAY = "2026-12-28";
const setup = async (t, options) => {
  const clinic = await createClinic(t, options);
  const helpers = entryHelpers(clinic);
  const saved = async (action) => (await action).body.data.transaction;
  return { ...clinic, ...helpers, saved, view: async (id, person) => (await clinic.call(transactionRoute, { person, params: { id } })).body.data };
};

test("F a staff request changes no money, alerts the owner once and can be rejected", async (t) => {
  const { cashIn, saved, requestCorrection, reject, requests, balance, call, view, audits } = await setup(t);
  const entry = await saved(cashIn(200, {}, { person: "aarav" }));
  assert.equal(code(await requestCorrection(entry.id, { amountInput: "100" }, { person: "priya" })), "not_found", "only your own entry");
  assert.equal(code(await requestCorrection(entry.id, { reason: " " })), "invalid_input");
  assert.equal(code(await requestCorrection(entry.id, {})), "invalid_input", "something must change");
  const key = randomUUID();
  const made = await requestCorrection(entry.id, { amountInput: "100" }, { key });
  assert.equal(code(made), "ok");
  assert.equal((await requestCorrection(entry.id, { amountInput: "100" }, { key })).body.data.wasIdempotentReplay, true);
  assert.equal(code(await requestCorrection(entry.id, { amountInput: "90" })), "duplicate_submission", "one pending request at a time");
  assert.equal(await balance(), 1020000);
  const inbox = (await call(listNotificationsRoute)).body.data.notifications;
  assert.equal(inbox.filter((alert) => alert.type === "correction_requested").length, 1);

  const { data } = await requests();
  const [request] = data.requests;
  assert.deepEqual([data.pendingCount, request.status, request.originalSnapshot.amountPaise, request.proposedChanges.amountPaise, request.originalTransactionRef, request.requestedByName], [1, "pending", 20000, 10000, "CT-IN-101", "Aarav Menon"]);
  assert.equal((await view(entry.id, "admin")).pendingCorrectionRequestRef, "CT-CR-001");
  assert.equal(code(await reject(request.id, " ")), "invalid_input");
  assert.equal(code(await reject(request.id)), "ok");
  assert.equal(code(await reject(request.id)), "conflict");
  assert.equal(await balance(), 1020000);
  const own = await view(entry.id, "aarav");
  assert.deepEqual([own.latestCorrectionRequest.status, own.latestCorrectionRequest.resolutionReason], ["rejected", "Original is right"]);
  assert.equal(code(await requestCorrection(entry.id, { amountInput: "100" })), "ok", "a new request after a rejection");
  assert.equal((await audits("correction_requested")).length, 2);
  assert.equal((await audits("correction_request_rejected")).length, 1);
});

test("requests are only for today's open day, and access is checked again after waiting", async (t) => {
  const { cashIn, saved, requestCorrection, countCash, addDay, call, ids, ownerUrl, ownerQuery, signInAs } = await setup(t);
  const entry = await saved(cashIn(200, {}, { person: "aarav" }));
  await signInAs("aarav");
  const counter = await holdCounter(ownerUrl);
  const pending = requestCorrection(entry.id, { amountInput: "100" });
  await counter.waitForQueue();
  await counter.query("delete from user_category_permissions where user_id = 2");
  await counter.release();
  assert.equal(code(await pending), "not_found");
  assert.equal((await ownerQuery("select count(*) as n from correction_requests"))[0].n, 0);

  await ownerQuery("insert into user_category_permissions (public_id, user_id, category_id, department_id, can_cash_in, can_expense) values (gen_random_uuid(), 2, 1, 1, true, true)");
  await countCash(10200);
  assert.equal(code(await requestCorrection(entry.id, { amountInput: "100" })), "closed_day");
});

for (const [name, kind, first, next, result] of [
  ["raise cash in", "cash_in", 5000, "5,100", 1510000],
  ["lower cash in", "cash_in", 8500, "8000", 1800000],
  ["lower expense", "expense", 1200, "800", 920000],
  ["reverse cash in", "cash_in", 500, null, 1000000],
  ["reverse expense", "expense", 500, null, 1000000],
]) {
  test(`E049–E050 ${name}: original stays, a reversal and replacement explain it`, async (t) => {
    const { cashIn, expense, saved, correct, preview, balance, ownerQuery, view, audits } = await setup(t);
    const entry = await saved((kind === "cash_in" ? cashIn : expense)(first));
    const reason = next === null ? { kind: "reversal_only" } : { amountInput: next };
    const review = (await preview(entry.id, reason)).body.data;
    assert.equal(review.projectedDayBalancePaise, result);
    const key = randomUUID();
    const done = await correct(entry.id, reason, { key });
    assert.equal(code(done), "ok");
    assert.equal(await balance(), result);
    const rows = await ownerQuery("select entry_role, amount_paise, is_superseded from cash_transactions order by id");
    assert.deepEqual(rows.map((row) => row.entry_role), next === null ? ["standard", "reversal"] : ["standard", "reversal", "replacement"]);
    assert.equal(rows[0].is_superseded, true);
    assert.equal(rows[1].amount_paise, -first * 100);
    assert.equal(done.body.data.resolvedRequestId, null);
    const original = await view(entry.id);
    assert.deepEqual([original.effectiveStatus, original.canAdminCorrect, original.reversedByReferenceCode], ["superseded", false, "CT-REV-001"]);
    assert.equal(code(await correct(entry.id, reason)), "conflict", "an entry is corrected once");
    assert.equal(code(await correct(done.body.data.reversalTransaction.id, { kind: "reversal_only" })), "conflict");
    if (next !== null) {
      assert.equal(code(await correct(done.body.data.replacementTransaction.id, { amountInput: "1" })), "ok", "the replacement can be corrected again");
    }
    for (const action of ["correction_committed", "reversal_created"]) assert.equal((await audits(action)).length, next === null ? 1 : 2, action);
  });
}

test("a retry gives the same correction and a changed review is refused", async (t) => {
  const { cashIn, saved, post, preview, ownerQuery } = await setup(t);
  const entry = await saved(cashIn(500));
  const draft = { originalTransactionId: entry.id, kind: "reversal_and_replacement", amountInput: "400", reason: "Typo" };
  const { reviewRevision } = (await preview(entry.id, { amountInput: "400" })).body.data;
  await cashIn(1);
  assert.equal(code(await post(commitCorrectionRoute, { ...draft, reviewRevision })), "conflict");
  const fresh = (await preview(entry.id, { amountInput: "400" })).body.data.reviewRevision;
  const key = randomUUID();
  const done = await post(commitCorrectionRoute, { ...draft, reviewRevision: fresh }, { key });
  const again = await post(commitCorrectionRoute, { ...draft, reviewRevision: fresh }, { key });
  assert.equal(again.body.data.wasIdempotentReplay, true);
  assert.equal(again.body.data.operation.id, done.body.data.operation.id);
  assert.equal((await ownerQuery("select count(*) as n from corrections"))[0].n, 1);
  assert.equal(code(await post(commitCorrectionRoute, { ...draft, amountInput: "300", reviewRevision: fresh }, { key })), "duplicate_submission");
});

test("two owner tabs correcting one entry at once: one wins", async (t) => {
  const { cashIn, saved, preview, post, signInAs, balance } = await setup(t);
  const entry = await saved(cashIn(500));
  const drafts = await Promise.all(["100", "150"].map(async (amountInput) => ({
    originalTransactionId: entry.id, kind: "reversal_and_replacement", amountInput, reason: "Fix",
    reviewRevision: (await preview(entry.id, { amountInput })).body.data.reviewRevision,
  })));
  await signInAs("admin");
  const results = await Promise.all(drafts.map((draft) => post(commitCorrectionRoute, draft)));
  assert.deepEqual(results.map(code).sort(), ["conflict", "ok"]);
  assert.ok([1010000, 1015000].includes(await balance()));
});

test("a correction can't leave the drawer short, on its day or a later one", async (t) => {
  const { cashIn, handover, saved, correct, preview, addDay, ownerQuery, balance } = await setup(t, { openingPaise: 100000 });
  const entry = await saved(cashIn(500));
  await handover(1400);
  const review = (await preview(entry.id, { kind: "reversal_only" })).body.data;
  assert.equal(review.negativeBalanceBlocked, true);
  assert.equal(code(await correct(entry.id, { kind: "reversal_only" })), "insufficient_balance");
  assert.equal(await balance(), 10000);
  assert.equal((await ownerQuery("select count(*) as n from corrections"))[0].n, 0);
});

test("I K correcting an earlier open day moves later openings; a locked day is blocked but explained", async (t) => {
  const { addDay, post, cashIn, cashInBody, correct, preview, days, countCash, lock, ownerQuery, audits, ids } = await setup(t, { openingDate: YESTERDAY });
  const { previewEntryRoute } = await import("@backend/routes/entries");
  await addDay(YESTERDAY);
  await addDay(TODAY);
  const draft = { businessDate: YESTERDAY, backdateReason: "Late" };
  const { revision } = (await post(previewEntryRoute, { ...cashInBody(2000, draft), type: "cash_in" })).body.data;
  const entry = (await cashIn(2000, { ...draft, previewRevision: revision })).body.data.transaction;
  assert.equal(code(await correct(entry.id, { amountInput: "1500" })), "ok");
  assert.deepEqual(await days(), { [YESTERDAY]: [1000000, 1150000], [TODAY]: [1150000, 1150000] });
  assert.equal((await audits("opening_balance_reconciled")).length > 0, true);
  const replacement = (await ownerQuery("select public_id from cash_transactions where entry_role = 'replacement'"))[0].public_id;

  await countCash(11500, { day: YESTERDAY });
  await lock(11500, { day: YESTERDAY });
  const blocked = (await preview(replacement, { amountInput: "1" })).body.data;
  assert.equal(blocked.historicalImpact.policyBlocked, true);
  assert.equal(code(await correct(replacement, { amountInput: "1" })), "policy_blocked");
  assert.ok(ids);
});

test("a submitted day pauses corrections, and requests resolve with the correction", async (t) => {
  const { cashIn, saved, correct, requestCorrection, requests, countCash, view, ownerQuery } = await setup(t);
  const entry = await saved(cashIn(200, {}, { person: "aarav" }));
  await requestCorrection(entry.id, { amountInput: "100" });
  const [request] = (await requests()).data.requests;
  const done = await correct(entry.id, { amountInput: "100" });
  assert.equal(done.body.data.resolvedRequestId, request.id);
  const [after] = (await requests()).data.requests;
  assert.deepEqual([after.status, after.resolvedByName, after.correctionOperationId], ["corrected", "Meera Nair", done.body.data.operation.id]);
  const own = await view(done.body.data.replacementTransaction.id, "aarav");
  assert.deepEqual([own.isCorrectedReplacement, own.latestCorrectionRequest.status], [true, "corrected"]);

  await countCash(10100);
  assert.equal(code(await correct(done.body.data.replacementTransaction.id, { amountInput: "50" })), "closed_day");
});

test("E054 pharmacy references, category moves and receipts carry over", async (t) => {
  const { cashIn, expense, saved, correct, batch, ids, ownerQuery, call, view } = await setup(t);
  const first = await saved(cashIn(100, { ...batch, consolidatedReference: "A100" }, { person: "priya" }));
  await cashIn(100, { ...batch, consolidatedReference: "B100" });
  assert.equal(code(await correct(first.id, { consolidatedReference: " b100 " })), "duplicate_reference");
  assert.equal(code(await correct(first.id, { consolidatedReference: "a100", amountInput: "90" })), "ok", "its own old reference is free");

  const receiptId = (await call(uploadReceiptRoute, { person: "aarav", method: "POST", raw: Buffer.from("89504e470d0a1a0a", "hex"), headers: { "x-file-name": "a.png" } })).body.data.receiptId;
  const bill = await saved(expense(100, { receiptId }, { person: "aarav" }));
  const moved = await correct(bill.id, { categoryId: ids.food, amountInput: "100" });
  assert.equal(code(moved), "ok");
  const replacement = moved.body.data.replacementTransaction;
  assert.deepEqual([replacement.categoryName, replacement.actorName, replacement.receiptAttachment.id], ["Food", "Aarav Menon", receiptId]);
  assert.equal((await view(bill.id, "admin")).categoryName, "Yoga", "history keeps the old name");
  assert.equal(code(await correct(replacement.id, { categoryId: ids.ip })), "forbidden");
});

test("handover sources can be corrected; adjustments can't", async (t) => {
  const { handover, saved, correct, ids, countCash, lock, ownerQuery } = await setup(t);
  const out = await saved(handover(500));
  const fixed = await correct(out.id, { handoverSourceKey: `staff:${ids.aarav}`, amountInput: "300" });
  assert.equal(code(fixed), "ok");
  assert.deepEqual([fixed.body.data.replacementTransaction.sourceReference, fixed.body.data.replacementTransaction.handoverSourceUserId], ["Aarav Menon (Wellness & Treatment)", ids.aarav]);
  await countCash(9650);
  await lock(9650);
  const adjustment = (await ownerQuery("select public_id from cash_transactions where transaction_type = 'adjustment'"))[0].public_id;
  assert.equal(code(await correct(adjustment, { kind: "reversal_only" })), "forbidden");
});

test("corrections are the owner's alone, requests are staff's alone", async (t) => {
  const { cashIn, saved, preview, requestCorrection, requests } = await setup(t);
  const entry = await saved(cashIn(1, {}, { person: "aarav" }));
  assert.equal((await preview(entry.id, { amountInput: "2" }, { person: "aarav" })).status, 403);
  assert.equal((await requests({ person: "aarav" })).error.code, "forbidden");
  assert.equal(code(await requestCorrection(entry.id, { amountInput: "2" }, { person: "admin" })), "forbidden");
});
