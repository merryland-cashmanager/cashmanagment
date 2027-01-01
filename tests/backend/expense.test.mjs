import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { uploadReceiptRoute } from "@backend/routes/receipts";
import { createClinic, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const setup = async (t, options) => {
  const clinic = await createClinic(t, options);
  const upload = async (person) => (await clinic.call(uploadReceiptRoute, { person, method: "POST", raw: PNG, headers: { "x-file-name": "bill.png" } })).body.data.receiptId;
  return { ...clinic, ...entryHelpers(clinic), upload };
};

test("an expense lowers the balance and tells the owner, whoever records it", async (t) => {
  const { expense, balance, ownerQuery, audits } = await setup(t);
  const saved = (await expense("1,250.25", { recipient: " Green Valley ", remarks: "Kitchen" }, { person: "aarav" })).body.data;
  assert.deepEqual([saved.transaction.referenceCode, saved.transaction.amountPaise, saved.transaction.purpose, saved.transaction.recipient], ["CT-EX-101", 125025, "Supplies", "Green Valley"]);
  assert.deepEqual([saved.sharedCounter.sharedCashBalancePaise, saved.notificationCreated], [874975, true]);
  await expense(100);
  assert.equal(await balance(), 864975);
  const alerts = await ownerQuery("select n.public_id, n.notification_type, n.details, u.role from notifications n join users u on u.id = n.recipient_user_id order by n.id");
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].public_id, saved.notificationId);
  assert.ok(alerts.every((alert) => alert.role === "admin"));
  assert.deepEqual([alerts[0].details.actorName, alerts[0].details.balanceSnapshotAtEventPaise, alerts[0].details.hasReceipt], ["Aarav Menon", 874975, false]);
  assert.equal((await audits("expense_created")).length, 2);
});

test("cash can be spent to the last paisa and no further", async (t) => {
  const { expense, balance, count } = await setup(t);
  const refused = await expense("10000.01");
  assert.equal(refused.body.error.code, "insufficient_balance");
  assert.match(refused.body.error.message, /₹10,000\.00/);
  assert.equal(code(await expense(10000)), "ok");
  assert.equal(await balance(), 0);
  assert.equal(code(await expense("0.01")), "insufficient_balance");
  assert.equal(await count("notifications"), 1);
});

test("Q10 competing expenses, handovers and cash in never overspend", async (t) => {
  for (const [name, actions, outcomes] of [
    ["A two expenses", ({ expense }) => [expense(6000), expense(5000, {}, { person: "aarav" })], [400000, 500000]],
    ["B expense and handover", ({ expense, handover }) => [expense(4000, {}, { person: "aarav" }), handover(8000)], [600000, 200000]],
    ["C two handovers", ({ handover }) => [handover(6000), handover(6000)], [400000]],
    ["E both fit", ({ expense }) => [expense(4000), expense(6000)], [0]],
    ["D cash in", ({ cashIn }) => [cashIn(1000), cashIn(2000, {}, { person: "aarav" })], [1300000]],
  ]) {
    await t.test(name, async (t) => {
      const helpers = await setup(t);
      const results = (await Promise.all(actions(helpers))).map(code);
      assert.equal(results.filter((result) => result === "ok").length, /^[ED]/.test(name) ? 2 : 1);
      assert.ok(results.every((result) => ["ok", "insufficient_balance"].includes(result)));
      assert.ok(outcomes.includes(await helpers.balance()));
    });
  }
});

test("E021 ten retries give one expense and one alert", async (t) => {
  const { expense, count, signInAs } = await setup(t);
  await signInAs("aarav");
  const key = randomUUID();
  const results = await Promise.all(Array.from({ length: 10 }, () => expense(20, {}, { person: "aarav", key })));
  assert.ok(results.every((result) => code(result) === "ok"));
  assert.equal(new Set(results.map((result) => result.body.data.notificationId)).size, 1);
  assert.deepEqual([await count("cash_transactions"), await count("notifications")], [1, 1]);
  assert.equal(code(await expense(30, {}, { person: "aarav", key })), "duplicate_submission");
  assert.equal(code(await expense(20, {}, { person: "aarav" })), "ok", "a new form is a new expense");
});

test("a receipt belongs to one expense and to the person who uploaded it", async (t) => {
  const { expense, upload, count } = await setup(t);
  const receiptId = await upload("aarav");
  assert.equal(code(await expense(10, { receiptId }, { person: "admin" })), "invalid_input");
  assert.equal(code(await expense(10, { receiptId: randomUUID() }, { person: "aarav" })), "invalid_input");
  const key = randomUUID();
  const saved = await expense(10, { receiptId }, { person: "aarav", key });
  assert.equal(saved.body.data.transaction.receiptAttachment.id, receiptId);
  assert.equal((await expense(10, { receiptId }, { person: "aarav", key })).body.data.wasIdempotentReplay, true);
  assert.equal(code(await expense(10, { receiptId }, { person: "aarav" })), "invalid_input");
  assert.equal(await count("cash_transactions"), 1);
});

test("F5 expense details are checked on the server", async (t) => {
  const { expense, ids, count, addDay } = await setup(t);
  for (const [change, expected] of [
    [{ purpose: " " }, "invalid_input"], [{ purpose: "x".repeat(161) }, "invalid_input"], [{ recipient: "x".repeat(121) }, "invalid_input"],
    [{ remarks: "x".repeat(301) }, "invalid_input"], [{ amountInput: "1.001" }, "invalid_input"], [{ categoryId: "cat_yoga" }, "invalid_input"],
    [{ categoryId: randomUUID() }, "forbidden"], [{ departmentId: ids.pharmacy, categoryId: ids.ip }, "forbidden"], [{ openedBusinessDate: "2026-12-28" }, "date_rollover"],
  ]) assert.equal(code(await expense(1, change)), expected, JSON.stringify(change));
  await addDay(TODAY, "submitted");
  assert.equal(code(await expense(1)), "closed_day");
  assert.equal(await count("cash_transactions"), 0);
});

test("Backdate C an earlier expense may not leave any later day short", async (t) => {
  const { expense, addDay, post, handover, ids, days } = await setup(t, { openingDate: "2026-12-28", openingPaise: 100000 });
  const { previewEntryRoute } = await import("@backend/routes/entries");
  await addDay("2026-12-28");
  await handover(600);
  const draft = { businessDate: "2026-12-28", backdateReason: "Missed bill" };
  const preview = (await post(previewEntryRoute, { type: "expense", departmentId: ids.wellness, categoryId: ids.yoga, amountInput: "500", openedBusinessDate: TODAY, ...draft })).body.data;
  assert.equal(preview.issue, `Insufficient cash on ${TODAY}`);
  assert.equal(code(await expense(500, { ...draft, previewRevision: preview.revision })), "insufficient_balance");
  assert.deepEqual(await days(), { "2026-12-28": [100000, 100000], [TODAY]: [100000, 40000] });
});
