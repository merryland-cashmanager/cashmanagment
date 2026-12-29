import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { listNotificationsRoute, markReadRoute, notificationRoute } from "@backend/routes/notifications";
import { createClinic } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

async function setup(t) {
  const clinic = await createClinic(t);
  const list = async () => (await clinic.call(listNotificationsRoute)).body.data;
  const read = (body = {}) => clinic.call(markReadRoute, { method: "POST", body });
  const open = (id, person) => clinic.call(notificationRoute, { params: { id }, person });
  return { ...clinic, ...entryHelpers(clinic), list, read, open };
}

test("F13 alerts show the facts as they were, and link to the entry", async (t) => {
  const { expense, list, open } = await setup(t);
  const saved = (await expense(25, { recipient: "Example" }, { person: "aarav" })).body.data;
  const { notifications, unreadCount, totalCount } = await list();
  assert.deepEqual([unreadCount, totalCount], [1, 1]);
  const [alert] = notifications;
  assert.deepEqual(
    [alert.type, alert.title, alert.amountPaise, alert.actorName, alert.departmentName, alert.categoryName, alert.transactionRef, alert.relatedTransactionId, alert.readAt],
    ["expense_recorded", "Yoga Expense · ₹25.00", 2500, "Aarav Menon", "Wellness & Treatment", "Yoga", "CT-EX-101", saved.transaction.id, null],
  );
  const detail = (await open(alert.id)).body.data;
  assert.equal(detail.linkedTransaction.id, saved.transaction.id);
  assert.equal(detail.linkedTransactionMissing, false);
  assert.equal((await list()).unreadCount, 1, "looking doesn't mark it as read");
});

test("E067 marking as read keeps the first time, and never touches newer alerts", async (t) => {
  const { expense, list, read, clock } = await setup(t);
  await expense(1);
  const [first] = (await list()).notifications;
  assert.equal((await read({ ids: [first.id] })).body.data.markedCount, 1);
  const { readAt } = (await list()).notifications[0];
  clock.advance(60_000);
  assert.equal((await read({ ids: [first.id] })).body.data.markedCount, 0);
  assert.equal((await list()).notifications[0].readAt, readAt);

  await expense(2);
  const known = (await list()).notifications.map((alert) => alert.id);
  await expense(3);
  await read({ ids: known });
  assert.deepEqual((await list()).notifications.map((alert) => [alert.amountPaise, alert.readAt !== null]), [[300, false], [200, true], [100, true]]);
  assert.equal((await read()).body.data.markedCount, 1);
  assert.equal((await list()).unreadCount, 0);
});

test("alerts are only for the owner", async (t) => {
  const { expense, list, open, call } = await setup(t);
  await expense(1);
  const [alert] = (await list()).notifications;
  assert.equal(code(await open(alert.id, "aarav")), "forbidden");
  assert.equal(code(await call(listNotificationsRoute, { person: "aarav" })), "forbidden");
  assert.equal(code(await call(markReadRoute, { person: "aarav", method: "POST", body: {} })), "forbidden");
  assert.equal(code(await open(randomUUID())), "not_found");
});

test("the inbox shows the newest 200 and the true unread count", async (t) => {
  const { ownerQuery, list } = await setup(t);
  await ownerQuery(`insert into notifications (public_id, recipient_user_id, event_key, notification_type, details, created_at)
    select gen_random_uuid(), 1, 'e' || n, 'expense_recorded', json_build_object('title', n), '2026-12-01'::timestamptz + n * interval '1 minute' from generate_series(1, 205) n`);
  const { notifications, unreadCount, totalCount } = await list();
  assert.deepEqual([notifications.length, unreadCount, totalCount, notifications[0].title], [200, 205, 205, 205]);
});
