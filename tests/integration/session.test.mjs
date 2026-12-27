import test from "node:test";
import assert from "node:assert/strict";
import { demoStorageAdapter as store } from "@/stores/demo-storage";

test("session adapter persists only the reference in isolated storage", (t) => {
  const data = new Map();
  assert.equal(typeof globalThis.window, "undefined");
  globalThis.window = { localStorage: {
    setItem: (key, value) => data.set(key, value),
    getItem: key => data.get(key) ?? null,
    removeItem: key => data.delete(key),
  }};
  t.after(() => { delete globalThis.window; });
  const signedInAt = "2026-12-10T10:00:00Z";
  store.writeSessionReference({user: {id:"fixture", name:"omit"}, signedInAt, sessionVersion:3});
  const expected = {userId:"fixture", signedInAt, sessionVersion:3};
  assert.deepEqual(JSON.parse([...data.values()][0]), expected);
  assert.deepEqual(store.readSessionReference(), expected);
  store.clearSessionReference();
  assert.equal(store.readSessionReference(), null);
});
