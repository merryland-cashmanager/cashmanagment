import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { signInRoute } from "@backend/routes/auth";
import { createExpenseRoute } from "@backend/routes/expense";
import { dailyJobRoute } from "@backend/routes/maintenance";
import { createClinic, ist, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const YESTERDAY = "2026-12-28";
const SECRET = "test-cron-secret-0123456789";

async function setup(t, options) {
  const clinic = await createClinic(t, options);
  const run = (secret = SECRET) => clinic.call(dailyJobRoute, { person: null, headers: secret ? { authorization: `Bearer ${secret}` } : {} });
  return { ...clinic, ...entryHelpers(clinic), run };
}

test("an earlier open day raises one overdue alert, however often the job runs", async (t) => {
  const { cashIn, clock, run, count, ownerQuery } = await setup(t, { openingDate: YESTERDAY });
  clock.set(ist(YESTERDAY));
  await cashIn(500, { openedBusinessDate: YESTERDAY });
  clock.set(ist(TODAY));
  await cashIn(100);
  assert.equal((await run()).body.data.overdueAlerts, 1);
  assert.equal((await run()).body.data.overdueAlerts, 0);
  assert.equal(await count("notifications", "notification_type = 'closing_overdue'"), 1);
  const [alert] = await ownerQuery("select event_key, details from notifications where notification_type = 'closing_overdue'");
  assert.equal(alert.event_key, `closing_overdue:${YESTERDAY}`);
  assert.equal(alert.details.amountPaise, 1050000);
});

test("a submitted day raises nothing", async (t) => {
  const { cashIn, countCash, clock, run } = await setup(t, { openingDate: YESTERDAY });
  clock.set(ist(YESTERDAY));
  await cashIn(500, { openedBusinessDate: YESTERDAY });
  assert.equal(code(await countCash(10500, { day: YESTERDAY, openedBusinessDate: YESTERDAY })), "ok");
  clock.set(ist(TODAY));
  assert.equal((await run()).body.data.overdueAlerts, 0);
});

test("ended sessions and old retry keys are removed", async (t) => {
  const { cashIn, expense, clock, run, signInAs } = await setup(t);
  assert.equal(code(await expense(10, {}, { person: "aarav" })), "ok");
  await cashIn(1);
  await signInAs("priya");
  assert.deepEqual((await run()).body.data, { overdueAlerts: 0, sessionsRemoved: 0, keysRemoved: 0, attemptsRemoved: 0 });
  clock.advance(130 * 86_400_000);
  const { data } = (await run()).body;
  assert.ok(data.sessionsRemoved >= 1);
  assert.equal(data.keysRemoved, 2);
});

test("the job needs its secret", async (t) => {
  const { run, call } = await setup(t);
  for (const secret of [null, "wrong-secret-0123456789abc", `${SECRET}x`]) assert.equal((await run(secret)).status, 401);
  assert.equal((await run()).status, 200);
  assert.equal((await call(dailyJobRoute, { person: "admin" })).status, 401);
  assert.equal((await call(createExpenseRoute, { method: "POST", person: null, key: randomUUID(), body: {} })).status, 401);
});

test("old sign-in attempts are removed, recent ones keep their wait", async (t) => {
  const clinic = await createClinic(t);
  const attempt = (username) => clinic.call(signInRoute, { method: "POST", person: null, body: { username, password: "wrong password" } });
  await attempt("old-guess");
  clinic.clock.advance(91 * 86_400_000);
  await attempt("new-guess");
  assert.equal((await clinic.call(dailyJobRoute, { person: null, headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).status, 200);
  assert.deepEqual((await clinic.ownerQuery("select username_key from sign_in_attempts")).map((row) => row.username_key), ["new-guess"]);
});
