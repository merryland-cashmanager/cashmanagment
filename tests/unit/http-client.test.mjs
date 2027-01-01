import assert from "node:assert/strict";
import test from "node:test";
import { callApi, DATA_CHANGED_EVENT, setClientSession } from "../../src/services/http-client.ts";

function browser(t, answer) {
  const calls = [];
  const events = [];
  const signedOut = [];
  globalThis.window = new EventTarget();
  globalThis.window.addEventListener(DATA_CHANGED_EVENT, () => events.push("changed"));
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, ...init });
    return answer();
  });
  setClientSession("user-1", () => signedOut.push(true));
  t.after(() => delete globalThis.window);
  return { calls, events, signedOut };
}
const ok = (data) => () => Response.json({ ok: true, data });
const refused = (status, code, message) => () => Response.json({ ok: false, error: { code, message } }, { status });

test("a saved write sends who opened the page and the retry key, and announces itself once", async (t) => {
  const { calls, events } = browser(t, ok({ id: 1 }));
  assert.deepEqual(await callApi("POST", "/api/cash-in", { body: { a: 1 }, idempotencyKey: "key-1" }), { ok: true, data: { id: 1 } });
  assert.equal(calls[0].headers["x-cashtrack-user"], "user-1");
  assert.equal(calls[0].headers["idempotency-key"], "key-1");
  assert.equal(calls[0].body, '{"a":1}');
  assert.equal(events.length, 1);
});

test("reading, also by POST, announces nothing", async (t) => {
  const { events } = browser(t, ok(null));
  await callApi("GET", "/api/catalog");
  await callApi("POST", "/api/reports", { body: {}, read: true });
  assert.equal(events.length, 0);
});

test("a write with no clear answer says it is safe to try again", async (t) => {
  for (const answer of [() => Promise.reject(new TypeError("offline")), () => new Response("<html>", { status: 502 }), refused(503, "unavailable", "Something went wrong.")]) {
    const { events } = browser(t, answer);
    const result = await callApi("POST", "/api/expenses", { body: {} });
    assert.equal(result.error.code, "unavailable");
    assert.match(result.error.message, /won't be saved twice/);
    assert.equal(events.length, 0);
    t.mock.restoreAll();
  }
});

test("a refusal keeps the server's own words", async (t) => {
  const { signedOut } = browser(t, refused(409, "insufficient_balance", "Not enough cash."));
  assert.deepEqual(await callApi("POST", "/api/expenses", { body: {} }), { ok: false, error: { code: "insufficient_balance", message: "Not enough cash." } });
  assert.equal(signedOut.length, 0);
});

test("an ended or changed session is reported to the app", async (t) => {
  for (const code of ["unauthenticated", "session_changed"]) {
    const { signedOut } = browser(t, refused(code === "unauthenticated" ? 401 : 409, code, "x"));
    await callApi("GET", "/api/catalog");
    assert.equal(signedOut.length, 1, code);
    t.mock.restoreAll();
  }
});
