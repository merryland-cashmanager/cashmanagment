import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { z } from "zod";
import { assertAuditSafe } from "@backend/core/audit";
import { defineRoute } from "@backend/core/define-route";
import { appError, SetupError } from "@backend/core/errors";
import { newPublicId } from "@backend/core/ids";
import { createClinic } from "./helpers/clinic.mjs";

const NAME_BODY = z.object({ name: z.string("Name is required.").min(1, "Name is required.") });

function captureErrors(t) {
  const lines = [];
  t.mock.method(console, "error", (...args) => lines.push(args.join(" ")));
  return lines;
}

test("route wrapper", async (t) => {
  const clinic = await createClinic(t);
  let ran = 0;
  const post = defineRoute({ access: "signed_in", body: NAME_BODY }, async ({ body, actor }) => {
    ran += 1;
    return { name: body.name, by: actor.id };
  });
  const send = (options) => clinic.call(post, { method: "POST", body: { name: "x" }, ...options });

  await t.test("answers in the app's shape and is never cached", async () => {
    const ok = await send({ person: "aarav" });
    assert.deepEqual(ok.body, { ok: true, data: { name: "x", by: clinic.ids.aarav } });
    assert.equal(ok.headers.get("cache-control"), "no-store");
    const refused = await send({ person: null });
    assert.equal(refused.status, 401);
    assert.equal(refused.body.error.code, "unauthenticated");
    assert.equal(refused.headers.get("cache-control"), "no-store");
  });

  await t.test("refuses writes from another site or with no origin", async () => {
    ran = 0;
    assert.equal((await send({ origin: "https://evil.example" })).status, 403);
    assert.equal((await send({ origin: null })).status, 403);
    assert.equal(ran, 0);
  });

  await t.test("refuses bad input with the first message", async () => {
    const invalid = await send({ body: { name: "" } });
    assert.equal(invalid.status, 400);
    assert.deepEqual(invalid.body.error, { code: "invalid_input", message: "Name is required." });
    assert.equal((await send({ raw: "{" })).status, 400);
    assert.equal((await send({ raw: JSON.stringify({ name: "x".repeat(70_000) }) })).status, 400);
  });

  await t.test("an id that isn't a UUID is simply not found", async () => {
    const get = defineRoute({ access: "signed_in" }, async () => "found");
    assert.equal((await clinic.call(get, { params: { id: "tx_1" } })).status, 404);
    assert.equal((await clinic.call(get, { params: { id: randomUUID() } })).status, 200);
  });

  await t.test("staff can't use an owner's route", async () => {
    const ownerOnly = defineRoute({ access: "signed_in", role: "admin" }, async () => "secret");
    const refused = await clinic.call(ownerOnly, { person: "aarav" });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error.code, "forbidden");
    assert.equal((await clinic.call(ownerOnly)).status, 200);
  });

  await t.test("a form left open by someone else can't save as the person now signed in", async () => {
    ran = 0;
    const refused = await send({ person: "priya", headers: { "x-cashtrack-user": clinic.ids.aarav } });
    assert.equal(refused.status, 409);
    assert.equal(refused.body.error.code, "session_changed");
    assert.equal(ran, 0);
    assert.equal((await send({ person: "priya", headers: { "x-cashtrack-user": clinic.ids.priya } })).status, 200);
  });

  await t.test("an unexpected error is hidden from the person and the log", async (t) => {
    const lines = captureErrors(t);
    const broken = defineRoute({ access: "signed_in" }, async () => {
      throw Object.assign(new Error("customer Asha paid 500"), { code: "XX000" });
    });
    const failed = await clinic.call(broken);
    assert.equal(failed.status, 503);
    assert.equal(failed.body.error.code, "unavailable");
    assert.doesNotMatch(JSON.stringify(failed.body) + lines.join(), /Asha|500/);
    assert.match(lines.join(), /XX000/);
    const line = JSON.parse(lines[0]);
    assert.deepEqual([line.method, line.path], ["GET", "/api/test"], "says which route failed");
    assert.match(line.at.join(), /route-wrapper\.test\.mjs/, "and where in the code");
  });

  await t.test("a missing setting is named in the log, not to the person", async (t) => {
    const lines = captureErrors(t);
    const unset = defineRoute({ access: "public" }, async () => { throw new SetupError("Check these settings: APP_ORIGIN"); });
    const failed = await clinic.call(unset, { person: null });
    assert.equal(failed.body.error.code, "unavailable");
    assert.doesNotMatch(JSON.stringify(failed.body), /APP_ORIGIN/);
    assert.match(lines.join(), /APP_ORIGIN/);
  });

  await t.test("known database refusals become clear errors", async () => {
    const failWith = (cause) => defineRoute({ access: "signed_in" }, async () => { throw Object.assign(new Error("Failed query"), { cause }); });
    for (const [cause, code, status] of [
      [{ code: "P0001", message: "insufficient_cash" }, "insufficient_balance", 409],
      [{ code: "P0001", message: "business_day_closed" }, "closed_day", 409],
      [{ code: "23505", constraint: "cash_transactions_batch_ref_uq" }, "duplicate_reference", 409],
      [{ code: "23505", constraint: "users_username_key_key" }, "duplicate_username", 409],
      [{ code: "23505", constraint: "categories_department_id_name_key_key" }, "duplicate_category", 409],
      [{ code: "55P03" }, "unavailable", 503],
      [{ code: "22021" }, "invalid_input", 400],
    ]) {
      const response = await clinic.call(failWith(cause));
      assert.deepEqual([response.body.error.code, response.status], [code, status]);
    }
  });

  await t.test("typed errors keep their code, status and wait time", async () => {
    const slow = defineRoute({ access: "public" }, async () => { throw appError("too_many_requests", "Wait.", 4); });
    const response = await clinic.call(slow, { person: null });
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "4");
  });
});

test("public ids are unique, version 7 and in time order", () => {
  const ids = Array.from({ length: 1000 }, () => newPublicId());
  assert.equal(new Set(ids).size, 1000);
  assert.ok(ids.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)));
  const time = (id) => parseInt(id.replace("-", "").slice(0, 12), 16);
  assert.ok(ids.every((id, i) => i === 0 || time(id) >= time(ids[i - 1])));
});

test("audit values can never hold a secret", () => {
  assert.doesNotThrow(() => assertAuditSafe({ name: "A", nested: { amountPaise: 1 } }));
  for (const bad of [{ password: "x" }, { tokenHash: "x" }, { nested: { initialPassword: "x" } }]) assert.throws(() => assertAuditSafe(bad));
});
