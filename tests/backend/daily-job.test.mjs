import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { signInRoute } from "@backend/routes/auth";
import { createReceiptStorage, createSupabaseStorage } from "@backend/core/receipt-storage";
import { createExpenseRoute } from "@backend/routes/expense";
import { dailyJobRoute } from "@backend/routes/maintenance";
import { uploadReceiptRoute } from "@backend/routes/receipts";
import { createClinic, ist, TODAY } from "./helpers/clinic.mjs";
import { code, entryHelpers, holdCounter } from "./helpers/entries.mjs";

const YESTERDAY = "2026-12-28";
const SECRET = "test-cron-secret-0123456789";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

async function setup(t, options) {
  const clinic = await createClinic(t, options);
  const run = (secret = SECRET) => clinic.call(dailyJobRoute, { person: null, headers: secret ? { authorization: `Bearer ${secret}` } : {} });
  const upload = async () =>
    (await clinic.call(uploadReceiptRoute, { method: "POST", person: "aarav", raw: PNG, headers: { "x-file-name": "bill.png" } })).body.data.receiptId;
  return { ...clinic, ...entryHelpers(clinic), run, upload };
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

test("old unused photos, ended sessions and old retry keys are removed", async (t) => {
  const { cashIn, expense, upload, clock, storage, run, count, signInAs } = await setup(t);
  const used = await upload();
  assert.equal(code(await expense(10, { receiptId: used }, { person: "aarav" })), "ok");
  await upload();
  await cashIn(1);
  await signInAs("priya");
  assert.deepEqual((await run()).body.data, { overdueAlerts: 0, receiptsRemoved: 0, sessionsRemoved: 0, keysRemoved: 0, attemptsRemoved: 0 });
  clock.advance(130 * 86_400_000);
  const { data } = (await run()).body;
  assert.equal(data.receiptsRemoved, 1);
  assert.ok(data.sessionsRemoved >= 1);
  assert.equal(data.keysRemoved, 2);
  assert.equal(await count("receipts"), 1);
  assert.equal(storage.files.size, 1);
});

test("a photo being attached while the job runs survives, or the expense fails cleanly", async (t) => {
  const { expense, upload, clock, run, count, ownerUrl, storage } = await setup(t);
  const receiptId = await upload();
  clock.advance(25 * 3_600_000);
  const gate = await holdCounter(ownerUrl);
  const openedBusinessDate = "2026-12-30";
  const running = Promise.all([expense(10, { receiptId, openedBusinessDate }), run()]);
  await gate.waitForQueue();
  await gate.release();
  const [saved, job] = await running;
  assert.equal(job.status, 200);
  if (saved.status === 200) {
    assert.equal(await count("receipts"), 1);
    assert.equal(storage.files.size, 1);
  } else {
    assert.equal(await count("cash_transactions"), 0);
    assert.equal(await count("receipts"), 0);
  }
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

test("Supabase storage sends the key in headers and treats a missing file as empty", async () => {
  const calls = [];
  const answers = [new Response("{}"), new Response(PNG), new Response('{"statusCode":"404","error":"not_found"}', { status: 400 }), new Response("{}"), new Response("no", { status: 500 })];
  const storage = createSupabaseStorage({ url: "https://project.supabase.co", secretKey: "sb_secret_test", bucket: "receipts" }, async (url, init = {}) => {
    calls.push([String(url), init.method ?? "GET", init.headers]);
    return answers.shift();
  });
  await storage.put("abc", PNG, "image/png");
  assert.deepEqual(Buffer.from(await storage.get("abc")), PNG);
  assert.equal(await storage.get("abc"), null);
  await storage.remove("abc");
  await assert.rejects(storage.put("abc", PNG, "image/png"), /Receipt storage/);
  const [url, method, headers] = calls[0];
  assert.deepEqual([url, method], ["https://project.supabase.co/storage/v1/object/receipts/abc", "POST"]);
  assert.equal(headers.apikey, "sb_secret_test");
  assert.equal(headers.authorization, undefined, "Supabase refuses the new secret keys as a bearer token");
  assert.equal(headers["content-type"], "image/png");
});

test("an older Supabase service key is a real token, so it goes in both headers", async () => {
  let headers;
  const storage = createSupabaseStorage({ url: "https://project.supabase.co", secretKey: "eyJhbGciOi.x.y", bucket: "receipts" }, async (_, init) => {
    headers = init.headers;
    return new Response("{}");
  });
  await storage.put("abc", PNG, "image/png");
  assert.deepEqual([headers.apikey, headers.authorization], ["eyJhbGciOi.x.y", "Bearer eyJhbGciOi.x.y"]);
});

test("in production without photo storage the app starts, and only photos are refused", async (t) => {
  const before = process.env.NODE_ENV;
  t.after(() => (before === undefined ? delete process.env.NODE_ENV : (process.env.NODE_ENV = before)));
  process.env.NODE_ENV = "production";
  const storage = createReceiptStorage();
  await assert.rejects(storage.put("abc", PNG, "image/png"), /not set up/);
  await assert.rejects(storage.get("abc"), /not set up/);
  await assert.rejects(storage.remove("abc"), /not set up/);
});
