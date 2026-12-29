import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { signInRoute } from "@backend/routes/auth";
import { createStaffRoute, resetPasswordRoute, setStaffActivationRoute, staffWorkspaceRoute, updateStaffRoute } from "@backend/routes/staff";
import { setCategoryActivationRoute } from "@backend/routes/categories";
import { createClinic, PASSWORD } from "./helpers/clinic.mjs";

const NEW_PASSWORD = "another good password";

async function setup(t) {
  const clinic = await createClinic(t);
  const { ids, call } = clinic;
  const yoga = { categoryId: ids.yoga, canCashIn: true, canExpense: true };
  const account = (changes = {}) => ({
    name: "New Person", username: "new.person", initialPassword: PASSWORD, confirmPassword: PASSWORD,
    departmentId: ids.wellness, categoryAssignments: [yoga], ...changes,
  });
  const create = (changes, options) => call(createStaffRoute, { method: "POST", body: account(changes), ...options });
  const update = (id, changes, options) =>
    call(updateStaffRoute, {
      method: "PATCH", params: { id },
      body: { name: "Aarav Menon", username: "staff01", departmentId: ids.wellness, categoryAssignments: [yoga], ...changes }, ...options,
    });
  const reset = (id, changes, options) =>
    call(resetPasswordRoute, { method: "POST", params: { id }, body: { newPassword: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, confirmed: true, ...changes }, ...options });
  const activate = (id, active, changes) => call(setStaffActivationRoute, { method: "POST", params: { id }, body: { active, confirmed: true, ...changes } });
  const signIn = (username, password) => call(signInRoute, { person: null, method: "POST", body: { username, password } });
  const isSignedIn = async (token) => (await clinic.call(staffWorkspaceRoute, { token })).status !== 401;
  return { ...clinic, yoga, create, update, reset, activate, signIn, isSignedIn };
}
const code = (response) => response.body.error?.code ?? "ok";

test("the staff list shows people, access and entry counts, but only to the owner", async (t) => {
  const { call, ids } = await setup(t);
  const { data } = (await call(staffWorkspaceRoute)).body;
  assert.deepEqual([data.totalStaffCount, data.activeStaffCount, data.inactiveStaffCount, data.catalogRevision], [2, 2, 0, 1]);
  const aarav = data.staffEntries.find((entry) => entry.id === ids.aarav);
  assert.deepEqual(
    [aarav.displayLabel, aarav.departmentName, aarav.hasUsableCashInCategory, aarav.hasUsableExpenseCategory, aarav.historicalTransactionCount],
    ["Aarav Menon (Wellness)", "Wellness & Treatment", true, true, 0],
  );
  assert.deepEqual(aarav.assignedCategories.map((category) => category.name).sort(), ["Food", "Yoga"]);
  assert.doesNotMatch(JSON.stringify(data), /hash|pbkdf2/i);
  assert.equal((await call(staffWorkspaceRoute, { person: "aarav" })).status, 403);
  assert.equal((await call(staffWorkspaceRoute, { person: null })).status, 401);
});

test("D new accounts are checked, start with only the access given, and can sign in", async (t) => {
  const { create, ids, yoga, audits, count, signIn } = await setup(t);
  for (const [change, expected] of [
    [{ name: "" }, "invalid_input"], [{ username: "" }, "invalid_input"], [{ username: "a b c" }, "invalid_input"],
    [{ initialPassword: "short", confirmPassword: "short" }, "invalid_input"], [{ confirmPassword: "different one" }, "invalid_input"],
    [{ departmentId: "" }, "invalid_input"], [{ departmentId: randomUUID() }, "validation_error"],
    [{ username: "OWNER" }, "duplicate_username"], [{ username: "STAFF01" }, "duplicate_username"],
    [{ categoryAssignments: [{ ...yoga, categoryId: randomUUID() }] }, "validation_error"],
    [{ categoryAssignments: [{ ...yoga, categoryId: ids.ip }] }, "validation_error"],
  ]) assert.equal(code(await create(change)), expected, JSON.stringify(change));
  assert.equal(await count("users"), 3);
  assert.equal(await count("audit_logs"), 0);

  const created = await create({ username: "  Test01 ", role: "admin" });
  const entry = created.body.data.workspace.staffEntries.find((staff) => staff.username === "Test01");
  assert.equal(entry.role, "staff");
  assert.deepEqual(entry.assignedCategories.map((category) => category.id), [ids.yoga]);
  assert.equal(created.body.data.workspace.catalogRevision, 2);
  assert.equal((await signIn("test01", PASSWORD)).status, 200);

  const none = (await create({ username: "nobody.yet", categoryAssignments: [] })).body.data.workspace.staffEntries.find((staff) => staff.username === "nobody.yet");
  assert.deepEqual(none.assignedCategories, []);
  const [audit] = await audits("staff_account_created");
  assert.equal(audit.entity_label, "Test01");
  assert.equal(audit.after_values.assignedCategories, "Yoga (Cash In+Expense)");
  assert.doesNotMatch(JSON.stringify(audit), new RegExp(PASSWORD));
});

test("E a password reset signs the person out and only the new password works", async (t) => {
  const { reset, ids, signInAs, isSignedIn, signIn, audits } = await setup(t);
  const token = await signInAs("aarav");
  assert.equal(code(await reset(ids.aarav, { confirmed: false })), "invalid_input");
  assert.equal(code(await reset(ids.aarav, { newPassword: "", confirmPassword: "" })), "invalid_input");
  assert.equal(code(await reset(ids.admin)), "admin_account_protected");
  assert.equal(code(await reset(randomUUID())), "not_found");
  assert.equal(await isSignedIn(token), true);
  assert.equal(code(await reset(ids.aarav, { expectedCatalogRevision: 1 })), "ok");
  assert.equal(code(await reset(ids.aarav, { expectedCatalogRevision: 1 })), "stale_revision");
  assert.equal(await isSignedIn(token), false);
  assert.equal((await signIn("staff01", PASSWORD)).status, 401);
  assert.equal((await signIn("staff01", NEW_PASSWORD)).status, 200);
  assert.equal((await audits("staff_password_reset")).length, 1);
  assert.equal((await audits("session_revoked")).length, 1);
});

test("F closing an account signs the person out; reopening keeps their password", async (t) => {
  const { activate, create, ids, signInAs, isSignedIn, signIn, audits } = await setup(t);
  const token = await signInAs("aarav");
  assert.equal(code(await activate(ids.aarav, false, { confirmed: false })), "invalid_input");
  assert.equal(code(await activate(ids.admin, false)), "admin_account_protected");
  assert.equal(code(await activate(ids.aarav, false)), "ok");
  assert.equal(code(await activate(ids.aarav, false)), "validation_error");
  assert.equal(await isSignedIn(token), false);
  assert.equal((await signIn("staff01", PASSWORD)).status, 401);
  assert.equal(code(await create({ username: "staff01" })), "duplicate_username", "a closed account keeps its username");
  assert.equal(code(await activate(ids.aarav, true)), "ok");
  assert.equal((await signIn("staff01", PASSWORD)).status, 200);
  assert.equal((await audits("staff_deactivated")).length, 1);
  assert.equal((await audits("staff_activated")).length, 1);
});

test("H changing a username or department signs the person out, a new name doesn't", async (t) => {
  const { update, ids, signInAs, isSignedIn, audits, ownerQuery } = await setup(t);
  let token = await signInAs("aarav");
  assert.equal(code(await update(ids.aarav, { name: "Aarav M" })), "ok");
  assert.equal(await isSignedIn(token), true);
  assert.equal(code(await update(ids.aarav, { username: "aarav.m" })), "ok");
  assert.equal(await isSignedIn(token), false);

  token = await signInAs("aarav");
  const move = { username: "aarav.m", departmentId: ids.pharmacy, categoryAssignments: [{ categoryId: ids.ip, canCashIn: true, canExpense: false }] };
  assert.equal(code(await update(ids.aarav, move)), "department_change_requires_confirmation");
  assert.equal(code(await update(ids.aarav, { ...move, confirmDepartmentChange: true, categoryAssignments: [{ categoryId: ids.yoga, canCashIn: true, canExpense: true }] })), "validation_error");
  const moved = await update(ids.aarav, { ...move, confirmDepartmentChange: true });
  assert.equal(await isSignedIn(token), false);
  const entry = moved.body.data.workspace.staffEntries.find((staff) => staff.id === ids.aarav);
  assert.deepEqual([entry.departmentId, entry.assignedCategories.map((category) => category.id)], [ids.pharmacy, [ids.ip]]);
  assert.equal((await ownerQuery("select count(*) as n from user_category_permissions where user_id = 2"))[0].n, 1, "old department's access is gone");
  for (const action of ["staff_details_updated", "staff_department_changed", "staff_categories_updated", "session_revoked"]) assert.ok((await audits(action)).length > 0, action);
  assert.equal(code(await update(ids.admin, { username: "boss" })), "admin_account_protected");
});

test("saving without changes writes nothing", async (t) => {
  const { update, ids, yoga, count } = await setup(t);
  const same = await update(ids.aarav, { categoryAssignments: [yoga, { ...yoga, categoryId: ids.food }] });
  assert.equal(same.body.data.workspace.catalogRevision, 1);
  assert.equal(await count("audit_logs"), 0);
});

test("two owner tabs saving from the same version: one wins", async (t) => {
  const { update, ids, count } = await setup(t);
  const results = await Promise.all(["First Name", "Second Name"].map((name) => update(ids.aarav, { name, expectedCatalogRevision: 1 })));
  assert.deepEqual(results.map(code).sort(), ["ok", "stale_revision"]);
  assert.equal(await count("audit_logs", "action = 'staff_details_updated'"), 1);
});

test("access to a closed category stays dormant and comes back with it", async (t) => {
  const { call, update, ids, yoga } = await setup(t);
  const toggle = (active) => call(setCategoryActivationRoute, { method: "POST", params: { id: ids.food }, body: { active, confirmed: true } });
  await toggle(false);
  assert.equal(code(await update(ids.aarav, { categoryAssignments: [{ ...yoga, categoryId: ids.food }] })), "validation_error");
  assert.equal(code(await update(ids.aarav, { name: "Aarav M", categoryAssignments: [yoga] })), "ok");
  await toggle(true);
  const { data } = (await call(staffWorkspaceRoute)).body;
  assert.deepEqual(data.staffEntries.find((staff) => staff.id === ids.aarav).assignedCategories.map((category) => category.name).sort(), ["Food", "Yoga"]);
});

test("L an owner signed out while saving saves nothing", async (t) => {
  const { create, ids, ownerUrl, signInAs, count } = await setup(t);
  await signInAs("admin");
  const client = new pg.Client(ownerUrl);
  await client.connect();
  await client.query("begin");
  await client.query("select 1 from cash_counter for update");
  const pending = create();
  await new Promise((resolve) => setTimeout(resolve, 200));
  await client.query("update user_sessions set revoked_at = clock_timestamp() where user_id = 1");
  await client.query("commit");
  await client.end();
  assert.equal(code(await pending), "unauthenticated");
  assert.equal(await count("users", `public_id not in ('${ids.admin}', '${ids.aarav}', '${ids.priya}')`), 0);
});
