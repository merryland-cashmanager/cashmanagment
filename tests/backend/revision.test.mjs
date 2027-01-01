import assert from "node:assert/strict";
import test from "node:test";
import { revisionRoute } from "@backend/routes/revision";
import { createClinic } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

test("the revision moves on every save, and only the owner counts unread alerts", async (t) => {
  const clinic = await createClinic(t);
  const { call, clock, ownerQuery } = clinic;
  const { expense } = entryHelpers(clinic);
  const read = async (person) => (await call(revisionRoute, { person })).body.data;
  const before = await read("admin");
  assert.deepEqual(Object.keys(before).sort(), ["catalogRevision", "ledgerRevision", "unreadCount"]);
  assert.equal(code(await expense(10, {}, { person: "aarav" })), "ok");
  const after = await read("admin");
  assert.ok(after.ledgerRevision > before.ledgerRevision);
  assert.equal(after.unreadCount, 1);
  assert.equal((await read("aarav")).unreadCount, 0);
  const lastSeen = async () => (await ownerQuery("select max(last_seen_at)::text as at from user_sessions"))[0].at;
  const seen = await lastSeen();
  clock.advance(20 * 60_000);
  await read("admin");
  assert.equal(await lastSeen(), seen);
  assert.equal((await call(revisionRoute, { person: null })).status, 401);
});
