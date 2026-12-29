import assert from "node:assert/strict";
import test from "node:test";
import { useSessionStore } from "../../src/stores/session-store.ts";

const SESSION = { user: { id: "user-1", name: "Aarav", username: "staff01", role: "staff", departmentId: "d", active: true }, signedInAt: "2026-12-29T04:30:00Z", sessionVersion: 1 };
const answerWith = (t, answer) => t.mock.method(globalThis, "fetch", async () => answer());
const offline = () => { throw new TypeError("offline"); };
const signedIn = () => useSessionStore.setState({ session: SESSION, hydrated: true, error: null });

test("losing the connection for a moment doesn't sign anyone out or lose their form", async (t) => {
  signedIn();
  answerWith(t, offline);
  await useSessionStore.getState().syncSession();
  assert.equal(useSessionStore.getState().session, SESSION);
});

test("a session the server ended is dropped at once", async (t) => {
  signedIn();
  answerWith(t, () => Response.json({ ok: true, data: null }));
  await useSessionStore.getState().syncSession();
  assert.equal(useSessionStore.getState().session, null);
});

test("a sign-out that didn't reach the server doesn't pretend it worked", async (t) => {
  signedIn();
  answerWith(t, offline);
  assert.equal(await useSessionStore.getState().signOut(), false);
  assert.equal(useSessionStore.getState().session, SESSION);
  answerWith(t, () => Response.json({ ok: true, data: null }));
  assert.equal(await useSessionStore.getState().signOut(), true);
  assert.equal(useSessionStore.getState().session, null);
});
