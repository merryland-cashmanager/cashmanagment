import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { defineRoute } from "@backend/core/define-route";
import { hashPassword } from "@backend/core/password";
import { signIn } from "@backend/services/auth/sign-in";
import { accessDeniedRoute, sessionRoute, signInRoute, signOutRoute } from "@backend/routes/auth";
import { createClinic, PASSWORD, refusal } from "./helpers/clinic.mjs";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const attempt = (clinic, username, password, ip = "10.0.0.1") =>
  clinic.call(signInRoute, { person: null, method: "POST", body: { username, password }, headers: { "x-real-ip": ip } });
const tokenFrom = (response) => /__Host-cashtrack_session=([^;]+)/.exec(response.headers.get("set-cookie"))[1];

test("signing in sets a protected cookie and stores only its hash", async (t) => {
  const clinic = await createClinic(t);
  const response = await attempt(clinic, "  STAFF01 ", PASSWORD);
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie");
  for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) assert.ok(cookie.includes(part), part);
  const token = tokenFrom(response);
  const [row] = await clinic.ownerQuery("select token_hash from user_sessions");
  assert.deepEqual(row.token_hash, createHash("sha256").update(token).digest());
  assert.ok(!JSON.stringify(response.body).includes(token));

  const { data } = response.body;
  assert.deepEqual([data.user.id, data.user.username, data.user.role, data.user.departmentId, data.user.avatarInitials], [
    clinic.ids.aarav, "staff01", "staff", clinic.ids.wellness, "AM",
  ]);
  const session = await clinic.call(sessionRoute, { token });
  assert.equal(session.body.data.user.id, clinic.ids.aarav);
  assert.doesNotMatch(JSON.stringify(session.body), /password|hash/i);
  const [audit] = await clinic.audits("login");
  assert.equal(audit.actor_name, "Aarav Menon");
  assert.doesNotMatch(JSON.stringify(audit), new RegExp(PASSWORD));
});

test("no session is not an error, just nobody", async (t) => {
  const clinic = await createClinic(t);
  assert.deepEqual((await clinic.call(sessionRoute, { person: null })).body, { ok: true, data: null });
  assert.deepEqual((await clinic.call(sessionRoute, { token: "made-up" })).body, { ok: true, data: null });
});

test("every failed sign-in looks the same", async (t) => {
  const clinic = await createClinic(t);
  await clinic.ownerQuery("update users set is_active = false where username = 'staff02'");
  const failures = [
    await attempt(clinic, "staff01", "wrong password"),
    await attempt(clinic, "nobody", "wrong password"),
    await attempt(clinic, "***", "wrong password"),
    await attempt(clinic, "staff02", PASSWORD),
  ];
  assert.ok(failures.every((failure) => failure.status === 401));
  assert.equal(new Set(failures.map((failure) => failure.body.error.message)).size, 1);
  assert.equal(await clinic.count("user_sessions"), 0);
  for (const body of [{ username: "", password: "" }, { username: 42, password: null }]) {
    assert.equal((await clinic.call(signInRoute, { person: null, method: "POST", body })).status, 400);
  }
});

test("wrong passwords cause a growing wait, even when guessed all at once", async (t) => {
  const clinic = await createClinic(t);
  const guess = () => attempt(clinic, "staff01", "wrong password");
  assert.deepEqual([(await guess()).status, (await guess()).status, (await guess()).status], [401, 401, 401]);
  const blocked = await guess();
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "2");
  assert.equal((await attempt(clinic, "staff01", PASSWORD, "10.0.0.2")).status, 200, "another address isn't blocked");
  clinic.clock.advance(2_000);
  assert.equal((await guess()).status, 401);
  assert.equal((await guess()).headers.get("retry-after"), "4");
  clinic.clock.advance(4_000);
  assert.equal((await attempt(clinic, "staff01", PASSWORD)).status, 200);
  assert.equal(await clinic.count("sign_in_attempts", "ip_address = '10.0.0.1'"), 0);

  const burst = await Promise.all(Array.from({ length: 10 }, () => attempt(clinic, "staff02", "wrong password")));
  assert.equal(burst.filter((response) => response.status === 401).length, 3);
  await clinic.ownerQuery("update sign_in_attempts set failed_count = 40, next_allowed_at = '2000-01-01'");
  await attempt(clinic, "staff02", "wrong password");
  assert.equal((await attempt(clinic, "staff02", "wrong password")).headers.get("retry-after"), "300");
});

test("sessions end after the agreed idle and total times", async (t) => {
  const clinic = await createClinic(t);
  const ping = defineRoute({ access: "signed_in" }, async () => "ok");
  const poll = defineRoute({ access: "signed_in", touchesSession: false }, async () => "ok");
  const start = clinic.clock();
  const status = async (route, token) => (await clinic.call(route, { token })).status;

  let staff = await clinic.signInAs("aarav");
  clinic.clock.advance(11 * HOUR);
  assert.equal(await status(ping, staff), 200, "activity extends the session");
  clinic.clock.advance(11 * HOUR);
  assert.equal(await status(poll, staff), 200);
  clinic.clock.advance(1 * HOUR);
  assert.equal(await status(poll, staff), 401, "the 30-second check never extends it");

  clinic.clock.set(start);
  const owner = await clinic.signInAs("admin");
  for (let day = 6; day <= 24; day += 6) {
    clinic.clock.set(new Date(start.getTime() + day * DAY));
    assert.equal(await status(ping, owner), 200);
  }
  clinic.clock.set(new Date(start.getTime() + 30 * DAY));
  assert.equal(await status(ping, owner), 401, "30 days at most");
  staff = await clinic.signInAs("admin");
  clinic.clock.advance(7 * DAY);
  assert.equal(await status(ping, staff), 401, "owner is signed out after 7 idle days");
});

test("signing out ends the session on the server", async (t) => {
  const clinic = await createClinic(t);
  const token = await clinic.signInAs("aarav");
  const response = await clinic.call(signOutRoute, { token, method: "POST" });
  assert.match(response.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal((await clinic.call(sessionRoute, { token })).body.data, null);
  assert.equal((await clinic.audits("logout")).length, 1);
  assert.equal((await clinic.call(signOutRoute, { token, method: "POST" })).status, 200, "signing out twice is fine");
});

test("signing in as someone else ends the old session in that browser", async (t) => {
  const clinic = await createClinic(t);
  const token = await clinic.signInAs("aarav");
  assert.equal((await clinic.call(signInRoute, { token, method: "POST", body: { username: "staff02", password: PASSWORD } })).status, 200);
  assert.equal((await clinic.call(sessionRoute, { token })).body.data, null);
});

test("a password reset during sign-in means no session", async (t) => {
  const clinic = await createClinic(t);
  const newHash = await hashPassword("a different password");
  const reset = new pg.Client(clinic.ownerUrl);
  await reset.connect();
  await reset.query("begin");
  await reset.query("update users set password_hash = $1, version = version + 1 where username = 'staff01'", [newHash]);
  // The old password is still the saved one, so the check passes. The sign-in then waits for the reset to finish.
  const promise = signIn(
    { db: clinic.db, clock: clinic.clock, ip: "10.0.0.1", userAgent: null, currentSessionId: null },
    { username: "staff01", password: PASSWORD },
  );
  setTimeout(() => reset.query("commit").then(() => reset.end()), 200);
  assert.equal(await refusal(promise), "unauthenticated");
  assert.equal(await clinic.count("user_sessions"), 0);
});

test("a blocked page is recorded once per session", async (t) => {
  const clinic = await createClinic(t);
  const report = () => clinic.call(accessDeniedRoute, { person: "aarav", method: "POST" });
  assert.equal((await report()).status, 200);
  await report();
  assert.equal((await clinic.audits("access_denied")).length, 1);
  await clinic.call(accessDeniedRoute, { person: "admin", method: "POST" });
  assert.equal((await clinic.audits("access_denied")).length, 1, "the owner may open every page");
});
